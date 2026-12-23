import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import { Card } from "@/components/ui/Card";
import { storeLabel } from "@/lib/storeLabel";
import { getRouteOutstanding } from "@/lib/routeOutstanding";
import { counterResult, istDateKey } from "@/lib/followUp";
import { RouteFollowUpList } from "@/components/admin/RouteFollowUpList";

export const dynamic = "force-dynamic";

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

function daysSince(d: Date): number {
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000));
}

// Pick a route, then tick off each party that owes money, as at the counter.
export default async function SalesmanFollowUpPage({ searchParams }: { searchParams: Promise<{ route?: string }> }) {
  const { route: routeId } = await searchParams;
  const session = await requireRole(["ADMIN"]);
  const db = getOrgScopedDb(session.orgId);

  if (!routeId) {
    const [routes, stores, listed, sums] = await Promise.all([
      db.route.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
      db.store.findMany({ select: { id: true, routeId: true } }),
      db.routeStore.findMany({ select: { routeId: true, storeId: true } }),
      db.ledgerEntry.groupBy({ by: ["storeId"], _sum: { outstandingAmount: true } }),
    ]);
    const due = new Map(sums.map((s) => [s.storeId, Number(s._sum.outstandingAmount ?? 0)]));
    // A route's parties: shops whose own route it is, plus shops on its visit list.
    const members = new Map<string, Set<string>>();
    const add = (r: string, s: string) => members.set(r, (members.get(r) ?? new Set<string>()).add(s));
    for (const s of stores) if (s.routeId) add(s.routeId, s.id);
    for (const l of listed) add(l.routeId, l.storeId);
    const rows = routes
      .map((r) => {
        const owing = [...(members.get(r.id) ?? [])].map((id) => due.get(id) ?? 0).filter((n) => n > 0);
        return { ...r, parties: owing.length, total: owing.reduce((a, b) => a + b, 0) };
      })
      .filter((r) => r.parties > 0);

    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <Card>
          <h1 className="text-lg font-bold text-slate-900">Salesman follow-up</h1>
          <p className="text-sm text-slate-500">Choose a route.</p>
        </Card>
        <ul className="grid gap-2 sm:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/team/admin/salesman-followup?route=${r.id}`} className="flex min-h-14 items-center justify-between gap-3 rounded-xl bg-white px-4 py-2 shadow-sm hover:bg-slate-50">
                <span>
                  <span className="block font-bold text-slate-900">{r.name}</span>
                  <span className="block text-xs text-slate-500">
                    {r.parties} {r.parties === 1 ? "party owes" : "parties owe"}
                  </span>
                </span>
                <span className="font-bold tabular-nums text-red-700">{rupees(r.total)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {rows.length === 0 && <p className="py-6 text-center text-slate-400">No outstanding on any route.</p>}
      </div>
    );
  }

  const route = await db.route.findUnique({ where: { id: routeId }, select: { name: true } });
  if (!route) notFound();
  const { parties, total } = await getRouteOutstanding(session.orgId, routeId, "visit");
  const today = await db.paymentFollowUp.findMany({
    where: { storeId: { in: parties.map((p) => p.storeId) }, createdAt: { gte: new Date(`${istDateKey()}T00:00:00+05:30`) } },
    select: { storeId: true, step: true, outcome: true, createdAt: true },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Link href="/team/admin/salesman-followup" className="inline-block text-sm font-semibold text-slate-600 hover:text-slate-900">
        ← All routes
      </Link>
      <Card>
        <h1 className="text-xl font-bold text-slate-900">{route.name}</h1>
        <p className="mt-1 text-2xl font-extrabold text-red-700">{rupees(total)}</p>
        <p className="text-xs text-slate-500">{parties.length} parties with dues, in visit order. Today&apos;s answers are shown.</p>
      </Card>
      <RouteFollowUpList
        key={routeId}
        parties={parties.map((p) => ({
          storeId: p.storeId,
          label: storeLabel(p.name, p.externalCode),
          outstanding: p.outstanding,
          bills: p.bills,
          oldestDays: p.oldestBill ? daysSince(p.oldestBill) : null,
          saved: counterResult(today.filter((t) => t.storeId === p.storeId)),
        }))}
      />
    </div>
  );
}
