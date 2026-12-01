import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { billSeries } from "@/lib/billSeries";
import { NO_SERIES, dueColour, oldestUnpaidBill, type DueColour } from "@/lib/dueAge";
import { followUpState, istDateKey, type FollowUpRecord, type FollowUpState } from "@/lib/followUp";

export interface PartyBill {
  invoiceNo: string | null;
  invoiceDate: string | null;
  amount: number;
  outstandingAmount: number;
}

export interface DueParty {
  storeId: string;
  name: string;
  code: string | null;
  phone: string | null;
  routeName: string | null;
  routeNames: string[];
  /** Staff assigned to any of the party's routes. */
  assigned: { id: string; name: string }[];
  /** Net of bills and credits. */
  outstanding: number;
  billCount: number;
  oldestBill: string | null;
  oldestDays: number | null;
  colour: DueColour;
  /** Unpaid bill amounts older than 60 days (credits not deducted). */
  over60: number;
  /** Unpaid bill amounts by bill age, matching AGE_BUCKETS. */
  buckets: number[];
  /** Credits and advances (zero or negative). */
  credits: number;
  /** Net outstanding by bill series. */
  series: Record<string, number>;
  /** Set when this party's bills come from an upload older than the latest one. */
  figuresFrom: string | null;
  follow: FollowUpState;
  lastBy: string | null;
  bills?: PartyBill[];
}

export interface DueData {
  parties: DueParty[];
  updatedAt: string | null;
  updatedFile: string | null;
}

export function toFollowUpRecord(r: {
  userName: string;
  step: string;
  outcome: string;
  note: string | null;
  promisedDate: Date | null;
  amount: unknown;
  nextFollowUp: Date | null;
  balanceAtEntry: unknown;
  createdAt: Date;
}): FollowUpRecord {
  return {
    userName: r.userName,
    step: r.step,
    outcome: r.outcome,
    note: r.note,
    promisedDate: r.promisedDate?.toISOString().slice(0, 10) ?? null,
    amount: r.amount == null ? null : Number(r.amount),
    nextFollowUp: r.nextFollowUp?.toISOString().slice(0, 10) ?? null,
    balanceAtEntry: Number(r.balanceAtEntry),
    createdAt: r.createdAt.toISOString(),
  };
}

/** Whole days between a bill's printed date and today in India. */
export function billAgeDays(invoiceDate: Date, now: Date = new Date()): number {
  const today = Date.parse(`${istDateKey(now)}T00:00:00Z`);
  const bill = Date.parse(`${invoiceDate.toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.max(0, Math.round((today - bill) / 86_400_000));
}

/** Every party that owes money, with its colour, bill ageing and follow-up state. */
export async function loadDueParties(orgId: string, options: { withBills?: boolean } = {}): Promise<DueData> {
  const db = getOrgScopedDb(orgId);
  const now = new Date();

  const [entries, batches] = await Promise.all([
    db.ledgerEntry.findMany({
      orderBy: { invoiceDate: "asc" },
      select: { storeId: true, invoiceNo: true, invoiceDate: true, amount: true, outstandingAmount: true, uploadBatchId: true },
    }),
    db.importBatch.findMany({
      where: { importType: "OUTSTANDING" },
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true, fileName: true },
    }),
  ]);

  const byStore = new Map<string, typeof entries>();
  for (const e of entries) {
    const list = byStore.get(e.storeId);
    if (list) list.push(e);
    else byStore.set(e.storeId, [e]);
  }
  const dueIds = [...byStore]
    .filter(([, list]) => Math.round(list.reduce((sum, e) => sum + Number(e.outstandingAmount), 0)) > 0)
    .map(([id]) => id);

  const [stores, listed, assignments, followUps] = await Promise.all([
    db.store.findMany({
      where: { id: { in: dueIds } },
      select: { id: true, name: true, externalCode: true, phone: true, route: { select: { id: true, name: true } } },
    }),
    db.routeStore.findMany({ where: { storeId: { in: dueIds } }, select: { storeId: true, route: { select: { id: true, name: true } } } }),
    db.routeAssignment.findMany({ select: { routeId: true, user: { select: { id: true, name: true, active: true } } } }),
    db.paymentFollowUp.findMany({ where: { storeId: { in: dueIds } }, orderBy: { createdAt: "desc" } }),
  ]);

  const peopleByRoute = new Map<string, { id: string; name: string }[]>();
  for (const a of assignments) {
    if (!a.user.active) continue;
    const list = peopleByRoute.get(a.routeId) ?? [];
    list.push({ id: a.user.id, name: a.user.name });
    peopleByRoute.set(a.routeId, list);
  }
  const listedByStore = new Map<string, { id: string; name: string }[]>();
  for (const l of listed) {
    const list = listedByStore.get(l.storeId) ?? [];
    list.push(l.route);
    listedByStore.set(l.storeId, list);
  }
  const followByStore = new Map<string, typeof followUps>();
  for (const f of followUps) {
    const list = followByStore.get(f.storeId) ?? [];
    list.push(f);
    followByStore.set(f.storeId, list);
  }

  const latest = batches[0] ?? null;
  const batchDate = new Map(batches.map((b) => [b.id, b.createdAt.toISOString()]));

  const parties: DueParty[] = stores.map((s) => {
    const list = byStore.get(s.id) ?? [];
    const routes = [...(s.route ? [s.route] : []), ...(listedByStore.get(s.id) ?? [])];
    const assigned = new Map(routes.flatMap((r) => peopleByRoute.get(r.id) ?? []).map((p) => [p.id, p]));
    const oldest = oldestUnpaidBill(list);

    const buckets = [0, 0, 0, 0];
    let outstanding = 0;
    let over60 = 0;
    let credits = 0;
    const series: Record<string, number> = {};
    let olderBatch: string | null = null;
    for (const e of list) {
      const due = Number(e.outstandingAmount);
      outstanding += due;
      const key = billSeries(e.invoiceNo) ?? NO_SERIES;
      series[key] = (series[key] ?? 0) + due;
      if (due < 0) credits += due;
      else if (e.invoiceDate) {
        const age = billAgeDays(e.invoiceDate, now);
        buckets[age <= 30 ? 0 : age <= 60 ? 1 : age <= 90 ? 2 : 3] += due;
        if (age > 60) over60 += due;
      }
      if (latest && e.uploadBatchId !== latest.id) olderBatch = batchDate.get(e.uploadBatchId) ?? olderBatch;
    }

    const follow = followUpState((followByStore.get(s.id) ?? []).map(toFollowUpRecord), oldest, now);

    return {
      storeId: s.id,
      name: s.name,
      code: s.externalCode,
      phone: s.phone,
      routeName: s.route?.name ?? routes[0]?.name ?? null,
      routeNames: [...new Set(routes.map((r) => r.name))],
      assigned: [...assigned.values()],
      outstanding,
      billCount: list.filter((e) => Number(e.outstandingAmount) !== 0).length,
      oldestBill: oldest?.toISOString() ?? null,
      oldestDays: oldest ? billAgeDays(oldest, now) : null,
      colour: dueColour(oldest, now),
      over60,
      buckets,
      credits,
      series,
      figuresFrom: olderBatch,
      follow,
      lastBy: follow.last?.userName ?? null,
      ...(options.withBills
        ? {
            bills: list
              .filter((e) => Number(e.outstandingAmount) !== 0)
              .map((e) => ({
                invoiceNo: e.invoiceNo,
                invoiceDate: e.invoiceDate?.toISOString() ?? null,
                amount: Number(e.amount),
                outstandingAmount: Number(e.outstandingAmount),
              })),
          }
        : {}),
    };
  });

  parties.sort((a, b) => b.outstanding - a.outstanding);
  return { parties, updatedAt: latest?.createdAt.toISOString() ?? null, updatedFile: latest?.fileName ?? null };
}

export interface TimelineItem {
  id: string;
  at: string;
  who: string;
  title: string;
  lines: string[];
}

/** Everything staff and the app know about one party's payments, newest first. */
export async function loadPaymentTimeline(orgId: string, storeId: string) {
  const db = getOrgScopedDb(orgId);
  const [followUps, calls, visits, reports] = await Promise.all([
    db.paymentFollowUp.findMany({ where: { storeId }, orderBy: { createdAt: "desc" } }),
    db.telecallerLog.findMany({
      where: {
        storeId,
        OR: [
          { paymentPromise: { not: null } },
          { collectionAmount: { not: null } },
          { noPaymentReason: { not: null } },
          { complaintNotes: { not: null } },
        ],
      },
      orderBy: { contactDate: "desc" },
      take: 30,
      include: { user: { select: { name: true } } },
    }),
    db.visit.findMany({
      where: { storeId, OR: [{ collectionAmount: { not: null } }, { notes: { not: null } }] },
      orderBy: { visitDate: "desc" },
      take: 30,
      select: { id: true, visitDate: true, collectionAmount: true, notes: true, user: { select: { name: true } } },
    }),
    db.paymentReport.findMany({ where: { storeId }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  return { followUps, calls, visits, reports };
}
