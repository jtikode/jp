import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/permissions";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { getTelecallerRoutes, type CallStore } from "@/lib/telecallerStores";
import { getOrderStats } from "@/lib/partyStars";
import { getCalledToday } from "@/lib/callsToday";
import { getPaymentStatusByStore } from "@/lib/telecallerDues";
import { CallRow } from "@/components/telecaller/CallRow";

export default async function TelecallerRouteOrdersPage({ params }: { params: Promise<{ routeId: string }> }) {
  const session = await requireRole(["TELECALLER"]);
  const orgId = session.orgId as string;
  const { routeId } = await params;

  const [{ routes, stores }, { stats }, called, payments] = await Promise.all([
    getTelecallerRoutes(orgId, session.userId as string),
    getOrderStats(orgId),
    getCalledToday(orgId),
    getPaymentStatusByStore(orgId),
  ]);
  const route = routes.find((r) => r.id === routeId);
  if (!route) notFound();

  const lastCalls = await getOrgScopedDb(orgId).telecallerLog.groupBy({
    by: ["storeId"],
    where: { storeId: { in: route.storeIds } },
    _max: { contactDate: true },
  });
  const lastCall = new Map(lastCalls.map((c) => [c.storeId, c._max?.contactDate ?? null]));

  // Most frequent buyers first; among equals, whoever was called longest ago.
  const sorted = route.storeIds
    .map((id) => stores.get(id))
    .filter((s): s is CallStore => !!s)
    .sort((a, b) => {
      const x = stats.get(a.id);
      const y = stats.get(b.id);
      return (
        (y?.stars ?? 0) - (x?.stars ?? 0) ||
        (y?.perMonth ?? 0) - (x?.perMonth ?? 0) ||
        (lastCall.get(a.id)?.getTime() ?? 0) - (lastCall.get(b.id)?.getTime() ?? 0) ||
        a.name.localeCompare(b.name)
      );
    });

  const toCall = sorted.filter((s) => stats.has(s.id) && !called.has(s.id));
  const done = sorted.filter((s) => called.has(s.id));
  const never = sorted.filter((s) => !stats.has(s.id) && !called.has(s.id));

  const row = (s: CallStore) => {
    const last = lastCall.get(s.id);
    return (
      <CallRow
        key={s.id}
        store={s}
        stats={stats.get(s.id)}
        due={payments.get(s.id)}
        href={`/team/telecaller/stores/${s.id}?from=orders&route=${routeId}`}
        lastCalled={
          called.has(s.id)
            ? "today"
            : last?.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })
        }
      />
    );
  };

  return (
    <div className="mx-auto max-w-md space-y-3">
      <Link href="/team/telecaller/orders" className="inline-block text-sm font-semibold text-slate-600">
        ← All routes
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900">{route.name}</h1>
        <p className="text-sm text-slate-500">
          {toCall.length} buyers to call · {done.length} called today
        </p>
        <p className="text-xs text-slate-500">★ 1 order a month or less · ★★ 2 a month · ★★★ 3, up to ★★★★★</p>
      </div>

      <ul className="space-y-2">{toCall.map(row)}</ul>
      {toCall.length === 0 && <p className="py-4 text-center text-slate-400">No buyers left to call on this route.</p>}

      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 text-sm font-bold text-green-700">✓ Called today ({done.length})</summary>
          <ul className="space-y-2">{done.map(row)}</ul>
        </details>
      )}
      {never.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 text-sm font-bold text-slate-600">
            Never bought from us ({never.length})
          </summary>
          <ul className="space-y-2">{never.map(row)}</ul>
        </details>
      )}
    </div>
  );
}
