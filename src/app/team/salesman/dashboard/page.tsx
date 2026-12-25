import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import { storeIdsOfRoute } from "@/lib/routeOutstanding";
import { RouteOutstandingList, type HomeRoute } from "@/components/salesman/RouteOutstandingList";
import { InstallAppButton } from "@/components/salesman/InstallAppButton";
import { DueReminders } from "@/components/salesman/DueReminders";
import { getMyDueReminders } from "@/actions/fieldActions";
import { getStartOfIstDayUtc, getStartOfIstMonthUtc, getEndOfIstMonthUtc } from "@/lib/istTime";
import { countVisitSplit } from "@/lib/visitSplit";
import Link from "next/link";
import { loadCalendarRoutes, progress } from "@/lib/giftCalendars";

export const dynamic = "force-dynamic";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// Home: the outstanding on every route given to this salesman. Tapping a route
// opens its parties (owing first), each with WhatsApp, visit-marking, follow-up and order buttons.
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

  const dayStart = getStartOfIstDayUtc();
  const now = new Date();
  const [splitToday, splitMonth] = await Promise.all([
    countVisitSplit(me.orgId, me.userId, dayStart, now),
    countVisitSplit(me.orgId, me.userId, getStartOfIstMonthUtc(now), getEndOfIstMonthUtc(now)),
  ]);
  const [due, todayMarks] = await Promise.all([
    getMyDueReminders(),
    db.partyVisitMark.groupBy({ by: ["outcome"], where: { userId: me.userId, createdAt: { gte: dayStart } }, _count: { _all: true } }),
  ]);
  // Calendars still to hand out on this salesman's own routes.
  const calendars = progress((await loadCalendarRoutes(me.orgId, me.userId as string)).filter((r) => r.mine).flatMap((r) => r.parties));
  const visitedToday = todayMarks.find((m) => m.outcome === "MET")?._count._all ?? 0;
  const notMetToday = todayMarks.find((m) => m.outcome === "NOT_MET")?._count._all ?? 0;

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
      {calendars.total > calendars.given && (
        <Link href="/team/salesman/gift-calendars" className="flex items-center justify-between rounded-xl bg-blue-700 px-4 py-3 text-white shadow-sm">
          <span className="font-bold">Give calendars: {calendars.total - calendars.given} shops left</span>
          <span className="text-sm font-semibold">Open →</span>
        </Link>
      )}
      <DueReminders initial={due} />
      <Link href="/team/salesman/performance" className="flex items-center justify-between rounded-xl bg-white px-4 py-2.5 text-sm shadow-sm">
        <span className="text-slate-600">
          Today: <b className="text-green-700">{visitedToday} visited</b> · <b className="text-orange-700">{notMetToday} not met</b>
        </span>
        <span className="font-semibold text-blue-700">My performance →</span>
      </Link>
      <div className="rounded-xl bg-white px-4 py-3 shadow-sm">
        <p className="mb-2 text-sm font-bold text-slate-900">Retailer visits</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-blue-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">Existing (with dues)</p>
            <p className="text-3xl font-extrabold text-slate-900">{splitToday.existing}</p>
            <p className="text-xs text-slate-500">today · {splitMonth.existing} this month</p>
          </div>
          <div className="rounded-lg bg-green-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-green-800">New / zero dues</p>
            <p className="text-3xl font-extrabold text-slate-900">{splitToday.fresh}</p>
            <p className="text-xs text-slate-500">today · {splitMonth.fresh} this month</p>
          </div>
        </div>
        <Link
          href="/team/salesman/stores/new"
          className="mt-3 flex min-h-11 items-center justify-center rounded-lg border-2 border-blue-600 text-sm font-bold text-blue-700 hover:bg-blue-50"
        >
          + Add new retailer
        </Link>
      </div>
      <Link href="/team/salesman/credit-map" className="flex items-center justify-between rounded-xl bg-white px-4 py-2.5 text-sm shadow-sm">
        <span className="text-slate-600">Parties that owe money, on the map</span>
        <span className="font-semibold text-blue-700">My Credit Map →</span>
      </Link>
      <RouteOutstandingList routes={routes} />
    </div>
  );
}
