import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { oldestUnpaidBill } from "@/lib/dueAge";
import { PaymentCallCard } from "@/components/telecaller/PaymentCallCard";
import type { CallStore } from "@/lib/telecallerStores";

/** Call and statement cards for the given shops, in the order given. */
export async function PaymentList({ orgId, stores, from }: { orgId: string; stores: CallStore[]; from?: string }) {
  const entries = await getOrgScopedDb(orgId).ledgerEntry.findMany({
    where: { storeId: { in: stores.map((s) => s.id) } },
    orderBy: { invoiceDate: "asc" },
  });
  const byStore = new Map<string, typeof entries>();
  for (const e of entries) {
    const list = byStore.get(e.storeId) ?? [];
    list.push(e);
    byStore.set(e.storeId, list);
  }

  return (
    <div className="space-y-2">
      {stores.map((store) => {
        const own = byStore.get(store.id) ?? [];
        return (
          <PaymentCallCard
            key={store.id}
            id={store.id}
            href={`/team/telecaller/stores/${store.id}${from ? `?from=payments&route=${from}` : ""}`}
            name={store.name}
            externalCode={store.externalCode}
            address={store.address}
            phone={store.phone}
            outstanding={own.reduce((sum, e) => sum + Number(e.outstandingAmount), 0)}
            oldestBill={oldestUnpaidBill(own)}
            entries={own.map((e) => ({
              invoiceNo: e.invoiceNo,
              invoiceDate: e.invoiceDate,
              amount: Number(e.amount),
              outstandingAmount: Number(e.outstandingAmount),
            }))}
          />
        );
      })}
    </div>
  );
}
