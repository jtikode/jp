import Link from "next/link";
import { requireRole } from "@/lib/permissions";
import { getTelecallerRoutes, searchStores } from "@/lib/telecallerStores";
import { getDuesByStore } from "@/lib/telecallerDues";
import { getCalledToday } from "@/lib/callsToday";
import { PaymentList } from "@/components/telecaller/PaymentList";
import { CallSearch } from "@/components/telecaller/CallSearch";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export default async function TelecallerPaymentsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await requireRole(["TELECALLER"]);
  const orgId = session.orgId as string;
  const query = (await searchParams).q?.trim() ?? "";

  const [{ routes, stores }, dues, called] = await Promise.all([
    getTelecallerRoutes(orgId, session.userId as string),
    getDuesByStore(orgId),
    getCalledToday(orgId),
  ]);

  const found = searchStores(stores, query)
    .filter((s) => (dues.get(s.id) ?? 0) > 0)
    .sort((a, b) => (dues.get(b.id) ?? 0) - (dues.get(a.id) ?? 0))
    .slice(0, 40);

  const rows = routes
    .map((r) => {
      const owing = r.storeIds.filter((id) => (dues.get(id) ?? 0) > 0);
      return {
        ...r,
        owing: owing.length,
        total: owing.reduce((sum, id) => sum + (dues.get(id) ?? 0), 0),
        calledToday: owing.filter((id) => called.has(id)).length,
      };
    })
    .filter((r) => r.owing > 0)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-md space-y-3">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Payment Call List</h1>
        <p className="text-sm text-slate-500">Pick a route. The biggest dues come first.</p>
      </div>
      <CallSearch query={query} />

      {query ? (
        <>
          <Link href="/team/telecaller/payments" className="inline-block text-sm font-semibold text-slate-600">
            ← All routes
          </Link>
          <PaymentList orgId={orgId} stores={found} />
          {found.length === 0 && <p className="py-6 text-center text-slate-400">No shop with dues matches &quot;{query}&quot;.</p>}
        </>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/team/telecaller/payments/${r.id}`}
                className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 shadow-sm hover:bg-slate-50"
              >
                <span>
                  <span className="block font-bold text-slate-900">{r.name}</span>
                  <span className="block text-xs text-slate-500">
                    {r.owing} shops owe
                    {r.calledToday > 0 && <span className="font-semibold text-green-700"> · ✓ {r.calledToday} called</span>}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="font-bold tabular-nums text-red-700">{inr(r.total)}</span>
                  <span className="text-lg text-slate-400">›</span>
                </span>
              </Link>
            </li>
          ))}
          {rows.length === 0 && <p className="py-6 text-center text-slate-400">No outstanding dues right now.</p>}
        </ul>
      )}
    </div>
  );
}
