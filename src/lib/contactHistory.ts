import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { dueColour, type DueColour } from "@/lib/dueAge";
import { effectiveResult, type ContactResultValue } from "@/lib/contactResults";
import { partyTags } from "@/lib/partyTags";

// Salesman visits and telecaller calls, read as one history per medical.

export interface Contact {
  id: string;
  kind: "visit" | "call";
  at: string;
  by: string;
  storeId: string;
  storeName: string;
  storeCode: string | null;
  route: string;
  result: ContactResultValue | null;
  hasOrder: boolean;
  noOrderReason: string | null;
  orderAmount: number | null;
  collection: number | null;
  notes: string[];
  photoUrl: string | null;
}

export interface TaggedParty {
  storeId: string;
  name: string;
  code: string | null;
  address: string;
  route: string;
  outstanding: number;
  colour: DueColour;
  tags: string[];
  last: Pick<Contact, "kind" | "at" | "by" | "result" | "hasOrder" | "noOrderReason" | "notes"> | null;
}

const LOOK_BACK_DAYS = 180;

const CONTACT_INCLUDE = {
  user: { select: { name: true } },
  store: { select: { name: true, externalCode: true, route: { select: { name: true } } } },
} as const;

async function readContacts(
  orgId: string,
  options: { storeIds?: string[]; userId?: string; since?: Date; take: number },
): Promise<Contact[]> {
  const db = getOrgScopedDb(orgId);
  const { storeIds, userId, since, take } = options;
  const who = { ...(storeIds ? { storeId: { in: storeIds } } : {}), ...(userId ? { userId } : {}) };

  const [visits, calls] = await Promise.all([
    db.visit.findMany({
      where: { ...who, ...(since ? { visitDate: { gte: since } } : {}) },
      include: CONTACT_INCLUDE,
      orderBy: { visitDate: "desc" },
      take,
    }),
    db.telecallerLog.findMany({
      where: { ...who, ...(since ? { contactDate: { gte: since } } : {}) },
      include: CONTACT_INCLUDE,
      orderBy: { contactDate: "desc" },
      take,
    }),
  ]);

  const base = (row: (typeof visits)[number] | (typeof calls)[number]) => ({
    by: row.user.name,
    storeId: row.storeId,
    storeName: row.store.name,
    storeCode: row.store.externalCode,
    route: row.store.route?.name ?? "No route",
    result: effectiveResult(row),
    hasOrder: row.hasOrder,
    noOrderReason: row.hasOrder ? null : row.noOrderReason,
    orderAmount: row.orderAmount != null ? Number(row.orderAmount) : null,
    collection: row.collectionAmount != null ? Number(row.collectionAmount) : null,
  });
  const present = (lines: (string | null | false)[]) => lines.filter((l): l is string => Boolean(l));

  const all: Contact[] = [
    ...visits.map((v) => ({
      ...base(v),
      id: `visit-${v.id}`,
      kind: "visit" as const,
      at: v.visitDate.toISOString(),
      notes: present([v.notes]),
      photoUrl: v.photoUrl.startsWith("http") ? v.photoUrl : null,
    })),
    ...calls.map((c) => ({
      ...base(c),
      id: `call-${c.id}`,
      kind: "call" as const,
      at: c.contactDate.toISOString(),
      notes: present([
        c.paymentPromise && `Payment promise: ${c.paymentPromise}`,
        c.noPaymentReason && `No payment: ${c.noPaymentReason}`,
        c.complaintNotes && `Complaint: ${c.complaintNotes}`,
      ]),
      photoUrl: null,
    })),
  ];
  return all.sort((a, b) => b.at.localeCompare(a.at));
}

export async function getStoreHistory(orgId: string, storeId: string): Promise<Contact[]> {
  return (await readContacts(orgId, { storeIds: [storeId], take: 50 })).slice(0, 50);
}

/** Every visit and call in the last `days` days, for one person or for all. */
export async function getContactLog(orgId: string, options: { days: number; userId?: string }): Promise<Contact[]> {
  const since = new Date(Date.now() - options.days * 86_400_000);
  return readContacts(orgId, { since, userId: options.userId, take: 2000 });
}

/** Medicals with their tags. `routeIds` limits the list to those routes' stores. */
export async function getTaggedParties(orgId: string, options: { routeIds?: string[] } = {}): Promise<TaggedParty[]> {
  const db = getOrgScopedDb(orgId);
  const { routeIds } = options;
  if (routeIds && routeIds.length === 0) return [];

  const stores = await db.store.findMany({
    where: routeIds
      ? { OR: [{ routeId: { in: routeIds } }, { routeStores: { some: { routeId: { in: routeIds } } } }] }
      : {},
    select: { id: true, name: true, externalCode: true, address: true, route: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
  const storeIds = stores.map((s) => s.id);
  if (storeIds.length === 0) return [];

  const now = new Date();
  const [contacts, lastVisits, sums, oldest] = await Promise.all([
    readContacts(orgId, { storeIds, since: new Date(now.getTime() - LOOK_BACK_DAYS * 86_400_000), take: 10000 }),
    db.visit.groupBy({ by: ["storeId"], where: { storeId: { in: storeIds } }, _max: { visitDate: true } }),
    db.ledgerEntry.groupBy({ by: ["storeId"], where: { storeId: { in: storeIds } }, _sum: { outstandingAmount: true } }),
    db.ledgerEntry.groupBy({
      by: ["storeId"],
      where: { storeId: { in: storeIds }, outstandingAmount: { gt: 0 } },
      _min: { invoiceDate: true },
    }),
  ]);

  const byStore = new Map<string, Contact[]>();
  for (const c of contacts) {
    const list = byStore.get(c.storeId);
    if (list) list.push(c);
    else byStore.set(c.storeId, [c]);
  }
  const lastVisit = new Map(lastVisits.map((v) => [v.storeId, v._max?.visitDate ?? null]));
  const owed = new Map(sums.map((s) => [s.storeId, Number(s._sum.outstandingAmount ?? 0)]));
  const oldestBill = new Map(oldest.map((o) => [o.storeId, o._min?.invoiceDate ?? null]));

  return stores.map((store) => {
    const history = byStore.get(store.id) ?? [];
    const outstanding = owed.get(store.id) ?? 0;
    const colour = dueColour(oldestBill.get(store.id) ?? null, now);
    const last = history[0];
    return {
      storeId: store.id,
      name: store.name,
      code: store.externalCode,
      address: store.address,
      route: store.route?.name ?? "No route",
      outstanding,
      colour,
      tags: partyTags({ contacts: history, lastVisit: lastVisit.get(store.id) ?? null, outstanding, colour, now }),
      last: last
        ? {
            kind: last.kind,
            at: last.at,
            by: last.by,
            result: last.result,
            hasOrder: last.hasOrder,
            noOrderReason: last.noOrderReason,
            notes: last.notes,
          }
        : null,
    };
  });
}
