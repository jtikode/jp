import Link from "next/link";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import { Card } from "@/components/ui/Card";
import { storeLabel } from "@/lib/storeLabel";
import { ExportExcelButton } from "@/components/ui/ExportExcelButton";
import { DueBadge } from "@/components/followup/DueBadge";
import { dueColour, dueColourLabels } from "@/lib/dueAge";

export default async function OutstandingPage() {
  const session = await requireRole(["ADMIN"]);
  const db = getOrgScopedDb(session.orgId);
  const grouped = await db.ledgerEntry.groupBy({
    by: ["storeId"],
    _sum: { outstandingAmount: true },
    _count: { _all: true },
    orderBy: { _sum: { outstandingAmount: "desc" } },
  });

  const stores = await db.store.findMany({
    where: { id: { in: grouped.map((g) => g.storeId) } },
    include: { route: true },
  });
  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const unpaid = await db.ledgerEntry.groupBy({
    by: ["storeId"],
    where: { outstandingAmount: { gt: 0 } },
    _min: { invoiceDate: true },
  });
  const oldestMap = new Map(unpaid.map((u) => [u.storeId, u._min?.invoiceDate ?? null]));
  const colourLabels = dueColourLabels();

  return (
    <div className="mx-auto max-w-4xl">
      <Card className="overflow-x-auto">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-bold text-slate-900">Outstanding</h1>
          <ExportExcelButton
            data={grouped
              .map((g) => {
                const store = storeMap.get(g.storeId);
                if (!store) return null;
                return {
                  Store: storeLabel(store.name, store.externalCode),
                  Route: store.route?.name ?? "",
                  Colour: Number(g._sum.outstandingAmount ?? 0) > 0 ? colourLabels[dueColour(oldestMap.get(g.storeId))] : "",
                  Invoices: g._count._all,
                  "Total Outstanding": Number(g._sum.outstandingAmount ?? 0),
                };
              })
              .filter((r): r is NonNullable<typeof r> => r !== null)}
            filename="live-outstanding"
          />
        </div>
        <p className="mb-4 text-xs font-medium text-amber-700">
          Updated weekly from the last uploaded statement, not real-time.
        </p>
        <Link href="/team/followups" className="mb-4 inline-block text-sm font-semibold text-blue-700 hover:underline">
          Payment follow-up chart →
        </Link>
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-4">Store</th>
              <th className="py-2 pr-4">Route</th>
              <th className="py-2 pr-4">Colour</th>
              <th className="py-2 pr-4">Invoices</th>
              <th className="py-2 pr-4">Total Outstanding</th>
              <th className="py-2 pr-4"></th>
            </tr>
          </thead>
          <tbody>
            {grouped.map((g) => {
              const store = storeMap.get(g.storeId);
              if (!store) return null;
              return (
                <tr key={g.storeId} className="border-b border-slate-100">
                  <td className="py-2 pr-4 font-medium text-slate-900">
                    {storeLabel(store.name, store.externalCode)}
                  </td>
                  <td className="py-2 pr-4 text-slate-600">{store.route?.name ?? "—"}</td>
                  <td className="py-2 pr-4">
                    {Number(g._sum.outstandingAmount ?? 0) > 0 ? <DueBadge oldestBill={oldestMap.get(g.storeId) ?? null} /> : "—"}
                  </td>
                  <td className="py-2 pr-4 text-slate-600">{g._count._all}</td>
                  <td className="py-2 pr-4 font-semibold text-red-700">
                    ₹{Number(g._sum.outstandingAmount ?? 0).toLocaleString("en-IN")}
                  </td>
                  <td className="py-2 pr-4">
                    <Link
                      href={`/team/admin/outstanding/${store.id}`}
                      className="text-sm font-semibold text-blue-700 hover:underline"
                    >
                      Details
                    </Link>
                  </td>
                </tr>
              );
            })}
            {grouped.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-400">
                  No outstanding data uploaded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
