import { getOrgScopedDb } from "@/lib/orgScopedDb";

/** Net outstanding per shop. */
export async function getDuesByStore(orgId: string): Promise<Map<string, number>> {
  const sums = await getOrgScopedDb(orgId).ledgerEntry.groupBy({ by: ["storeId"], _sum: { outstandingAmount: true } });
  return new Map(sums.map((s) => [s.storeId, Number(s._sum.outstandingAmount ?? 0)]));
}
