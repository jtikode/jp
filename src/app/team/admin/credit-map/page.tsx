import { requireRole } from "@/lib/permissions";
import { getCreditMap } from "@/lib/creditMap";
import { CreditMapPanel } from "@/components/map/CreditMapPanel";

export const dynamic = "force-dynamic";

export default async function AdminCreditMapPage() {
  const session = await requireRole(["ADMIN"]);
  const data = await getCreditMap(session.orgId);
  return (
    <CreditMapPanel
      data={data}
      heading="Credit Party Map"
      intro="Every party that owes money, coloured by how old its oldest unpaid bill is, or by route."
    />
  );
}
