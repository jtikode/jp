import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/permissions";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { Card } from "@/components/ui/Card";
import { ContactHistory } from "@/components/visits/ContactHistory";
import { storeLabel } from "@/lib/storeLabel";

export const dynamic = "force-dynamic";

export default async function PartyHistoryPage({ params }: { params: Promise<{ storeId: string }> }) {
  const session = await requireRole(["ADMIN", "SALESMAN", "TELECALLER"]);
  const { storeId } = await params;
  const store = await getOrgScopedDb(session.orgId).store.findUnique({ where: { id: storeId } });
  if (!store) notFound();

  const action =
    session.role === "SALESMAN"
      ? { href: `/team/salesman/stores/${store.id}/visit`, label: "Record a visit" }
      : session.role === "TELECALLER"
        ? { href: `/team/telecaller/stores/${store.id}`, label: "Record a call" }
        : { href: `/team/outstanding/party/${store.id}`, label: "Open bills" };

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Link href="/team/visits" className="text-sm font-semibold text-slate-600 hover:text-slate-900">
        ← Visit Tags
      </Link>
      <Card>
        <p className="font-semibold text-slate-900">{storeLabel(store.name, store.externalCode)}</p>
        <p className="text-sm text-slate-500">{store.address}</p>
        <Link href={action.href} className="mt-2 inline-block text-sm font-semibold text-blue-700 hover:underline">
          {action.label} →
        </Link>
      </Card>
      <ContactHistory storeId={store.id} />
    </div>
  );
}
