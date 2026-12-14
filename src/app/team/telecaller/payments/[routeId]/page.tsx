import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/permissions";
import { getTelecallerRoutes, type CallStore } from "@/lib/telecallerStores";
import { getDuesByStore } from "@/lib/telecallerDues";
import { getCalledToday } from "@/lib/callsToday";
import { PaymentList } from "@/components/telecaller/PaymentList";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export default async function TelecallerRoutePaymentsPage({ params }: { params: Promise<{ routeId: string }> }) {
  const session = await requireRole(["TELECALLER"]);
  const orgId = session.orgId as string;
  const { routeId } = await params;

  const [{ routes, stores }, dues, called] = await Promise.all([
    getTelecallerRoutes(orgId, session.userId as string),
    getDuesByStore(orgId),
    getCalledToday(orgId),
  ]);
  const route = routes.find((r) => r.id === routeId);
  if (!route) notFound();

  const owing = route.storeIds
    .map((id) => stores.get(id))
    .filter((s): s is CallStore => !!s && (dues.get(s.id) ?? 0) > 0)
    .sort((a, b) => (dues.get(b.id) ?? 0) - (dues.get(a.id) ?? 0));
  const toCall = owing.filter((s) => !called.has(s.id));
  const done = owing.filter((s) => called.has(s.id));
  const total = owing.reduce((sum, s) => sum + (dues.get(s.id) ?? 0), 0);

  return (
    <div className="mx-auto max-w-md space-y-3">
      <Link href="/team/telecaller/payments" className="inline-block text-sm font-semibold text-slate-600">
        ← All routes
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900">{route.name}</h1>
        <p className="text-sm text-slate-500">
          {toCall.length} to call · {done.length} called today · {inr(total)} due
        </p>
      </div>

      <PaymentList orgId={orgId} stores={toCall} from={routeId} />
      {toCall.length === 0 && <p className="py-4 text-center text-slate-400">Nobody left to call on this route.</p>}

      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 text-sm font-bold text-green-700">✓ Called today ({done.length})</summary>
          <PaymentList orgId={orgId} stores={done} from={routeId} />
        </details>
      )}
    </div>
  );
}
