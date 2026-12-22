import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import { Card } from "@/components/ui/Card";
import { storeLabel } from "@/lib/storeLabel";
import { getRouteOutstanding } from "@/lib/routeOutstanding";
import { DueBadge } from "@/components/followup/DueBadge";
import { moveInVisitOrder } from "@/actions/visitOrderActions";

export const dynamic = "force-dynamic";

function daysSince(d: Date): number {
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000));
}

// Party-wise outstanding for any route (own or not).
export default async function RouteOutstandingPage({
  params,
  searchParams,
}: {
  params: Promise<{ routeId: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { routeId } = await params;
  const { edit } = await searchParams;
  const session = await requireRole(["ADMIN", "SALESMAN", "TELECALLER", "WAREHOUSE"]);
  const orgId = session.orgId;
  const db = getOrgScopedDb(orgId);

  const [route, mine] = await Promise.all([
    db.route.findUnique({ where: { id: routeId }, select: { name: true } }),
    db.routeAssignment.findFirst({ where: { userId: session.userId, routeId }, select: { id: true } }),
  ]);
  if (!route) notFound();

  // A salesman sees the route in the order he visits it, and can rearrange his own routes.
  const isSalesman = session.role === "SALESMAN";
  const canEdit = isSalesman && !!mine;
  const editing = canEdit && edit === "1";
  const { parties, total, partyCount } = await getRouteOutstanding(orgId, routeId, isSalesman ? "visit" : "dues");

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Link href="/team/outstanding" className="inline-block text-sm font-semibold text-slate-600 hover:text-slate-900">
        ← Outstanding
      </Link>

      <Card>
        <h1 className="text-xl font-bold text-slate-900">{route.name}</h1>
        {!mine && <p className="text-xs font-medium text-slate-500">Not one of your routes</p>}
        <p className="mt-2 text-2xl font-extrabold text-red-700">₹{Math.round(total).toLocaleString("en-IN")}</p>
        <p className="text-xs text-slate-500">
          {parties.length} of {partyCount} parties have dues
        </p>
        {canEdit && parties.length > 1 && (
          <Link
            href={editing ? `/team/outstanding/${routeId}` : `/team/outstanding/${routeId}?edit=1`}
            className={`mt-3 flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-bold ${
              editing ? "bg-blue-600 text-white hover:bg-blue-700" : "border-2 border-blue-600 text-blue-700 hover:bg-blue-50"
            }`}
          >
            {editing ? "Done" : "Edit sequence"}
          </Link>
        )}
        {editing && (
          <p className="mt-2 text-xs text-slate-500">
            Tap the arrows to move a party up or down. This is the order you visit them in.
          </p>
        )}
      </Card>

      <div className="space-y-2">
        {parties.map((p, i) => {
          const prev = parties[i - 1];
          const next = parties[i + 1];
          const body = (
            <div className="flex items-start justify-between gap-3">
              {isSalesman && (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-800">
                  {i + 1}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900">{storeLabel(p.name, p.externalCode)}</p>
                <p className="text-xs text-slate-500">
                  {p.bills} {p.bills === 1 ? "bill" : "bills"}
                  {p.oldestBill ? ` · oldest ${daysSince(p.oldestBill)} days` : ""}
                </p>
                <div className="mt-1">
                  <DueBadge oldestBill={p.oldestBill} />
                </div>
              </div>
              <p className="shrink-0 text-lg font-bold text-red-700">₹{Math.round(p.outstanding).toLocaleString("en-IN")}</p>
            </div>
          );
          if (!editing) {
            return (
              <Link key={p.storeId} href={`/team/outstanding/party/${p.storeId}`}>
                <Card className="mb-2 hover:bg-slate-50">{body}</Card>
              </Link>
            );
          }
          // Edit mode: arrows instead of a link, so a tap never opens the party by mistake.
          return (
            <Card key={p.storeId} className="mb-2">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">{body}</div>
                <div className="flex shrink-0 flex-col gap-1">
                  <form action={prev ? moveInVisitOrder.bind(null, routeId, p.storeId, prev.storeId, "before") : undefined}>
                    <button
                      type="submit"
                      disabled={!prev}
                      aria-label={`Move ${p.name} up`}
                      className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-lg font-bold text-slate-800 hover:bg-slate-200 disabled:opacity-30"
                    >
                      ▲
                    </button>
                  </form>
                  <form action={next ? moveInVisitOrder.bind(null, routeId, p.storeId, next.storeId, "after") : undefined}>
                    <button
                      type="submit"
                      disabled={!next}
                      aria-label={`Move ${p.name} down`}
                      className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-lg font-bold text-slate-800 hover:bg-slate-200 disabled:opacity-30"
                    >
                      ▼
                    </button>
                  </form>
                </div>
              </div>
            </Card>
          );
        })}
        {parties.length === 0 && <p className="py-6 text-center text-slate-400">No outstanding on this route.</p>}
      </div>
    </div>
  );
}
