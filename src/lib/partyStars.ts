import { getOrgScopedDb } from "@/lib/orgScopedDb";

export interface OrderStats {
  /** 0 = never bought; 1 = one order a month or less; 2 = about two a month; up to 5. */
  stars: number;
  perMonth: number;
  /** Ready to show, e.g. "10 Dec" or, when only the month is known, "Nov 2026". */
  lastOrder: string | null;
}

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 91; // three months

const dayMonth = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const monthYear = (d: Date) => d.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

/**
 * How often each shop orders, keyed by store id. A shop missing from the map has
 * never bought from us. Orders are counted as separate billing days in the three
 * months up to the newest bill on record, so two bills on one day are one order.
 */
export async function getOrderStats(orgId: string): Promise<{ stats: Map<string, OrderStats>; asOf: Date | null }> {
  const db = getOrgScopedDb(orgId);
  const newest = await db.salesBill.aggregate({ _max: { billDate: true } });
  const asOf = newest._max.billDate ?? null;
  const since = new Date((asOf?.getTime() ?? 0) - WINDOW_DAYS * DAY_MS);

  const [recent, billed, numbered, company, fast, ledger, orders, history, anyBill] = await Promise.all([
    db.salesBill.groupBy({ by: ["storeId", "billDate"], where: { billDate: { gt: since } } }),
    db.salesBill.groupBy({
      by: ["storeId"],
      where: { NOT: { billNo: { startsWith: "FY25/" } } },
      _max: { billDate: true },
    }),
    db.salesBill.groupBy({
      by: ["storeId"],
      where: { NOT: [{ billNo: { startsWith: "FY25/" } }, { billNo: { startsWith: "MONTH/" } }] },
      _max: { billDate: true },
    }),
    // Older records that show a shop has bought, even if not lately.
    db.companySale.groupBy({ by: ["storeId"] }),
    db.fastOrderItem.groupBy({ by: ["storeId"] }),
    db.ledgerEntry.groupBy({ by: ["storeId"] }),
    db.order.groupBy({ by: ["storeId"], where: { status: { not: "CANCELLED" } } }),
    db.purchaseHistoryItem.groupBy({ by: ["storeId"] }),
    db.salesBill.groupBy({ by: ["storeId"] }),
  ]);

  const days = new Map<string, number>();
  for (const r of recent) days.set(r.storeId, (days.get(r.storeId) ?? 0) + 1);
  const lastAny = new Map(billed.map((r) => [r.storeId, r._max?.billDate ?? null]));
  const lastExact = new Map(numbered.map((r) => [r.storeId, r._max?.billDate ?? null]));

  const stats = new Map<string, OrderStats>();
  for (const { storeId } of [...anyBill, ...company, ...fast, ...ledger, ...orders, ...history]) {
    if (stats.has(storeId)) continue;
    const perMonth = (days.get(storeId) ?? 0) / 3;
    const last = lastAny.get(storeId) ?? null;
    const exact = lastExact.get(storeId) ?? null;
    stats.set(storeId, {
      stars: Math.min(5, Math.max(1, Math.round(perMonth))),
      perMonth,
      lastOrder: !last ? null : exact && monthYear(exact) === monthYear(last) ? dayMonth(exact) : monthYear(last),
    });
  }
  return { stats, asOf };
}
