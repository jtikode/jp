import { getOrgScopedDb } from "@/lib/orgScopedDb";

export type VisitSplit = {
  /** Retailers who owe us money (a regular, existing relationship). */
  existing: number;
  /** Retailers with zero outstanding: new, or not a regular buyer. */
  fresh: number;
};

/**
 * Splits a salesman's "visited" marks in a period into two numbers:
 * EXISTING = the retailer has outstanding dues right now, FRESH = zero outstanding
 * (new or not a regular retailer). Same marks as the "visited" count on the home page.
 */
export async function countVisitSplit(orgId: string, userId: string, from: Date, to: Date): Promise<VisitSplit> {
  const db = getOrgScopedDb(orgId);
  const marks = await db.partyVisitMark.findMany({
    where: { userId, outcome: "MET", createdAt: { gte: from, lte: to } },
    select: { storeId: true },
  });
  if (marks.length === 0) return { existing: 0, fresh: 0 };

  const storeIds = [...new Set(marks.map((m) => m.storeId))];
  const owing = await db.ledgerEntry.groupBy({
    by: ["storeId"],
    where: { storeId: { in: storeIds } },
    _sum: { outstandingAmount: true },
  });
  const owes = new Set(owing.filter((o) => Number(o._sum.outstandingAmount ?? 0) >= 1).map((o) => o.storeId));

  let existing = 0;
  for (const m of marks) if (owes.has(m.storeId)) existing++;
  return { existing, fresh: marks.length - existing };
}
