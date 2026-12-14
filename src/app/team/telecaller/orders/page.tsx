import Link from "next/link";
import { requireRole } from "@/lib/permissions";
import { getTelecallerRoutes, searchStores, type CallStore } from "@/lib/telecallerStores";
import { getOrderStats } from "@/lib/partyStars";
import { getCalledToday } from "@/lib/callsToday";
import { getPaymentStatusByStore } from "@/lib/telecallerDues";
import { CallRow } from "@/components/telecaller/CallRow";
import { CallSearch } from "@/components/telecaller/CallSearch";

export default async function TelecallerOrdersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await requireRole(["TELECALLER"]);
  const orgId = session.orgId as string;
  const query = (await searchParams).q?.trim() ?? "";

  const [{ routes, stores, dueToday }, { stats }, called, payments] = await Promise.all([
    getTelecallerRoutes(orgId, session.userId as string),
    getOrderStats(orgId),
    getCalledToday(orgId),
    getPaymentStatusByStore(orgId),
  ]);

  const found: CallStore[] = searchStores(stores, query)
    .sort((a, b) => (stats.get(b.id)?.stars ?? 0) - (stats.get(a.id)?.stars ?? 0) || a.name.localeCompare(b.name))
    .slice(0, 40);

  const rows = routes
    .map((r) => ({
      ...r,
      buyers: r.storeIds.filter((id) => stats.has(id)).length,
      calledToday: r.storeIds.filter((id) => called.has(id)).length,
      today: dueToday.has(r.id),
    }))
    .sort((a, b) => Number(b.today) - Number(a.today) || b.buyers - a.buyers || a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-md space-y-3">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Order Call List</h1>
        <p className="text-sm text-slate-500">Pick a route. Shops that buy most often come first.</p>
      </div>
      <CallSearch query={query} />

      {query ? (
        <>
          <Link href="/team/telecaller/orders" className="inline-block text-sm font-semibold text-slate-600">
            ← All routes
          </Link>
          <ul className="space-y-2">
            {found.map((s) => (
              <CallRow key={s.id} store={s} stats={stats.get(s.id)} due={payments.get(s.id)} href={`/team/telecaller/stores/${s.id}`} />
            ))}
          </ul>
          {found.length === 0 && <p className="py-6 text-center text-slate-400">No shop matches &quot;{query}&quot;.</p>}
        </>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/team/telecaller/orders/${r.id}`}
                className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 shadow-sm hover:bg-slate-50"
              >
                <span>
                  <span className="block font-bold text-slate-900">{r.name}</span>
                  <span className="block text-xs text-slate-500">
                    {r.buyers} buyers · {r.storeIds.length} shops
                  </span>
                </span>
                <span className="flex items-center gap-2 text-xs font-semibold">
                  {r.today && <span className="rounded-full bg-blue-100 px-2 py-1 text-blue-700">Today</span>}
                  {r.calledToday > 0 && <span className="text-green-700">✓ {r.calledToday} called</span>}
                  <span className="text-lg text-slate-400">›</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
