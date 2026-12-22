import Link from "next/link";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { getSession } from "@/lib/session";
import { Card } from "@/components/ui/Card";
import { AddRetailerForm } from "@/components/forms/AddRetailerForm";

export const dynamic = "force-dynamic";

// A salesman adds a medical that is not in the app yet, then enters its first visit.
export default async function AddRetailerPage() {
  const session = await getSession();
  const db = getOrgScopedDb(session.orgId as string);
  const assignments = await db.routeAssignment.findMany({
    where: { userId: session.userId },
    include: { route: { select: { id: true, name: true } } },
  });
  const routes = assignments.map((a) => a.route).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Card>
        <h1 className="text-xl font-bold text-slate-900">Add new retailer</h1>
        <p className="mt-1 text-sm text-slate-500">
          For a medical that is not in the app yet. After saving you go straight to its visit.
        </p>
        <Link href="/team/outstanding" className="mt-2 inline-block text-sm font-semibold text-blue-700 hover:underline">
          ← Back to Outstanding
        </Link>
      </Card>
      <Card>
        {routes.length === 0 ? (
          <p className="text-center text-slate-400">No routes assigned to you.</p>
        ) : (
          <AddRetailerForm routes={routes} />
        )}
      </Card>
    </div>
  );
}
