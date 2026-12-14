import { getOrgScopedDb } from "@/lib/orgScopedDb";

/** Net outstanding per shop. */
export async function getDuesByStore(orgId: string): Promise<Map<string, number>> {
  const sums = await getOrgScopedDb(orgId).ledgerEntry.groupBy({ by: ["storeId"], _sum: { outstandingAmount: true } });
  return new Map(sums.map((s) => [s.storeId, Number(s._sum.outstandingAmount ?? 0)]));
}

export interface PaymentStatus {
  amount: number;
  /** Oldest bill still unpaid; it decides the colour. */
  oldestBill: Date | null;
}

/** Shops that owe money, with what is needed to colour them. Shops with nothing due are left out. */
export async function getPaymentStatusByStore(orgId: string): Promise<Map<string, PaymentStatus>> {
  const [dues, unpaid] = await Promise.all([
    getDuesByStore(orgId),
    getOrgScopedDb(orgId).ledgerEntry.groupBy({
      by: ["storeId"],
      where: { outstandingAmount: { gt: 0 }, invoiceDate: { not: null } },
      _min: { invoiceDate: true },
    }),
  ]);
  const oldest = new Map(unpaid.map((u) => [u.storeId, u._min?.invoiceDate ?? null]));
  return new Map(
    [...dues]
      .filter(([, amount]) => amount > 0)
      .map(([storeId, amount]) => [storeId, { amount, oldestBill: oldest.get(storeId) ?? null }]),
  );
}
