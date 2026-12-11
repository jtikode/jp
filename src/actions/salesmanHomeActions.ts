"use server";

import { assertRole } from "@/lib/permissions";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { storeIdsOfRoute } from "@/lib/routeOutstanding";
import { toWhatsAppNumber } from "@/lib/waLink";
import { getSession } from "@/lib/session";
import type { MessageBill } from "@/lib/routeMessages";

export interface HomeParty {
  storeId: string;
  name: string;
  code: string | null;
  /** WhatsApp number (digits with 91), or null when none on file. */
  whatsapp: string | null;
  total: number;
  bills: MessageBill[];
}

const ddmmyyyy = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" }).replace(/\//g, "-");

/** Every party on one of the salesman's own routes, in visit order, with its bills. */
export async function getMyRouteParties(routeId: string): Promise<HomeParty[]> {
  const me = await assertRole(["SALESMAN"]);
  if (typeof routeId !== "string" || !/^[a-z0-9]{10,40}$/i.test(routeId)) return [];
  const db = getOrgScopedDb(me.orgId);
  const mine = await db.routeAssignment.findFirst({ where: { userId: me.userId, routeId }, select: { id: true } });
  if (!mine) return [];

  const storeIds = await storeIdsOfRoute(me.orgId, routeId);
  if (storeIds.length === 0) return [];
  const [stores, entries] = await Promise.all([
    db.store.findMany({
      where: { id: { in: storeIds } },
      select: { id: true, name: true, externalCode: true, phone: true, orderGiverWhatsapp: true, visitSequence: true },
    }),
    db.ledgerEntry.findMany({
      where: { storeId: { in: storeIds }, outstandingAmount: { not: 0 } },
      select: { storeId: true, invoiceNo: true, invoiceDate: true, dueDate: true, outstandingAmount: true, importedAt: true },
    }),
  ]);

  const billsByStore = new Map<string, typeof entries>();
  for (const e of entries) billsByStore.set(e.storeId, [...(billsByStore.get(e.storeId) ?? []), e]);

  return stores
    .map((s) => {
      const rows = (billsByStore.get(s.id) ?? []).sort(
        (a, b) => (a.invoiceDate?.getTime() ?? Infinity) - (b.invoiceDate?.getTime() ?? Infinity),
      );
      const asOn = rows.length ? Math.max(...rows.map((r) => r.importedAt.getTime())) : Date.now();
      const bills: MessageBill[] = rows.map((r) => {
        const from = r.dueDate ?? r.invoiceDate;
        return {
          no: r.invoiceNo ?? "-",
          date: r.invoiceDate ? ddmmyyyy(r.invoiceDate) : "-",
          amount: Math.round(Number(r.outstandingAmount)),
          days: from ? Math.max(0, Math.floor((asOn - from.getTime()) / 86_400_000)) : null,
        };
      });
      return {
        storeId: s.id,
        name: s.name.replace(/\s+/g, " ").trim(),
        code: s.externalCode,
        whatsapp: (s.phone && toWhatsAppNumber(s.phone)) || (s.orderGiverWhatsapp && toWhatsAppNumber(s.orderGiverWhatsapp)) || null,
        total: bills.reduce((a, b) => a + b.amount, 0),
        bills,
        seq: s.visitSequence ?? Number.MAX_SAFE_INTEGER,
      };
    })
    .sort((a, b) => a.seq - b.seq || a.name.localeCompare(b.name))
    .map((p): HomeParty => ({ storeId: p.storeId, name: p.name, code: p.code, whatsapp: p.whatsapp, total: p.total, bills: p.bills }));
}

/**
 * Re-issues the staff sign-in cookie with a fresh lifetime, so a salesman who
 * opens the app at least once in 400 days is never signed out unless they
 * press Log out. Called quietly from the app once a day.
 */
export async function keepStaffSignedIn(): Promise<void> {
  const session = await getSession();
  if (!session.userId || !session.orgId || !session.role) return;
  await session.save();
}
