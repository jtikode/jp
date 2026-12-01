import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/permissions";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { loadDueParties } from "@/lib/collections";
import { loadStoreOperations } from "@/lib/storeOps";
import { dueColourLabels } from "@/lib/dueAge";
import { CollectionsDashboard } from "@/components/admin/controlRoom/CollectionsDashboard";
import { StoreOperations } from "@/components/admin/controlRoom/StoreOperations";
import { DataAsOf } from "@/components/followup/DataAsOf";

export const metadata: Metadata = { title: "Business Dashboard | J P Traders", robots: { index: false, follow: false } };

export const dynamic = "force-dynamic";

const TABS = [
  { key: "collections", label: "Collections" },
  { key: "operations", label: "Store operations" },
] as const;

export default async function ControlRoomPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await requireRole(["ADMIN"]);
  const tab = (await searchParams).tab === "operations" ? "operations" : "collections";

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">Business dashboard</h1>
        <nav className="flex gap-2" aria-label="Dashboard sections">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/team/admin/control-room?tab=${t.key}`}
              aria-current={tab === t.key ? "page" : undefined}
              className={
                tab === t.key
                  ? "min-h-11 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white"
                  : "min-h-11 rounded-lg border-2 border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              }
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
      {tab === "collections" ? <Collections orgId={session.orgId} /> : <Operations orgId={session.orgId} />}
    </div>
  );
}

async function Collections({ orgId }: { orgId: string }) {
  const [data, distributors] = await Promise.all([
    loadDueParties(orgId, { withBills: true }),
    getOrgScopedDb(orgId).store.count({ where: { distributorRatePercent: { gt: 0 } } }),
  ]);
  return (
    <div className="space-y-4">
      <DataAsOf data={data} />
      <CollectionsDashboard parties={data.parties} colourLabels={dueColourLabels()} />
      <p className="text-xs text-slate-500">
        A retailer / distributor split is not shown because only {distributors} {distributors === 1 ? "shop is" : "shops are"} marked as a distributor in the app.
        The app keeps only the latest outstanding, so it has no record of past totals; a lower balance after an upload is not proof of payment.
      </p>
    </div>
  );
}

async function Operations({ orgId }: { orgId: string }) {
  return <StoreOperations ops={await loadStoreOperations(orgId)} />;
}
