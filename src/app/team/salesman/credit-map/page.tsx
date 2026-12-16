import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import { getCreditMap } from "@/lib/creditMap";
import { CreditMapPanel } from "@/components/map/CreditMapPanel";

export const dynamic = "force-dynamic";

// A salesman sees the credit parties on his own routes, the same scope as the
// Outstanding tab; other routes are not listed here.
export default async function SalesmanCreditMapPage() {
  const session = await requireRole(["SALESMAN"]);
  const orgId = session.orgId as string;
  const assignments = await getOrgScopedDb(orgId).routeAssignment.findMany({
    where: { userId: session.userId as string },
    select: { routeId: true },
  });
  const data = await getCreditMap(orgId, { routeIds: assignments.map((a) => a.routeId) });
  return (
    <CreditMapPanel
      data={data}
      heading="My Credit Map"
      intro="Parties on your routes that owe money. Tap a pin to see the amount and open the bills."
    />
  );
}
