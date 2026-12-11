import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import { storeIdsOfRoute } from "@/lib/routeOutstanding";
import { RouteOutstandingList, type HomeRoute } from "@/components/salesman/RouteOutstandingList";
import { InstallAppButton } from "@/components/salesman/InstallAppButton";

export const dynamic = "force-dynamic";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// Home: the outstanding on every route given to this salesman. Tapping a route
// opens its parties, each with Visit-tomorrow, O/S-reminder and Take-order buttons.
export default async function SalesmanHomePage() {
  const me = await requireRole(["SALESMAN"]);
  const db = getOrgScopedDb(me.orgId);

  const assignments = await db.routeAssignment.findMany({
    where: { userId: me.userId },
    select: { route: { select: { id: true, name: true } } },
  });
  const myRoutes = [...new Map(assignments.map((a) => [a.route.id, a.route])).values()];

  const storesByRoute = await Promise.all(myRoutes.map((r) => storeIdsOfRoute(me.orgId, r.id)));
  const allStoreIds = [...new Set(storesByRoute.flat())];
  const sums = allStoreIds.length
    ? await db.ledgerEntry.groupBy({
        by: ["storeId"],
        where: { storeId: { in: allStoreIds } },
        _sum: { outstandingAmount: true },
      })
    : [];
  const dueByStore = new Map(sums.map((s) => [s.storeId, Number(s._sum.outstandingAmount ?? 0)]));

  const routes: HomeRoute[] = myRoutes
    .map((r, i) => {
      const ids = storesByRoute[i];
      const dues = ids.map((id) => dueByStore.get(id) ?? 0).filter((d) => d > 0);
      return { id: r.id, name: r.name, total: dues.reduce((a, d) => a + d, 0), partiesWithDues: dues.length, parties: ids.length };
    })
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const grand = routes.reduce((a, r) => a + r.total, 0);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <InstallAppButton />
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Outstanding on my routes</h1>
          <p className="text-sm text-slate-500">Tap a route to see its parties.</p>
        </div>
        <p className="text-right">
          <span className="block text-xs text-slate-500">Total</span>
          <span className="text-lg font-bold tabular-nums text-red-700">{inr(grand)}</span>
        </p>
      </div>
      <RouteOutstandingList routes={routes} />
    </div>
  );
}
