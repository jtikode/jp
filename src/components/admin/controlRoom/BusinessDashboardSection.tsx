import { Suspense } from "react";
import Link from "next/link";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { loadDueParties } from "@/lib/collections";
import { loadStoreOperations } from "@/lib/storeOps";
import { dueColourLabels } from "@/lib/dueAge";
import { CollectionsDashboard } from "@/components/admin/controlRoom/CollectionsDashboard";
import { StoreOperations } from "@/components/admin/controlRoom/StoreOperations";
import { DataAsOf } from "@/components/followup/DataAsOf";

const TABS = [
  { key: "collections", label: "Collections" },
  { key: "operations", label: "Store operations" },
] as const;

export type BusinessTab = (typeof TABS)[number]["key"];

// The top half of the admin dashboard: collections and store operations.
export function BusinessDashboardSection({
  orgId,
  tab,
  hrefFor,
}: {
  orgId: string;
  tab: BusinessTab;
  hrefFor: (tab: BusinessTab) => string;
}) {
  return (
    <section id="business" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">Business dashboard</h1>
        <nav className="flex gap-2" aria-label="Business dashboard sections">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={hrefFor(t.key)}
              scroll={false}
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
      <Suspense key={tab} fallback={<p className="text-sm text-slate-500">Loading the business dashboard...</p>}>
        {tab === "collections" ? <Collections orgId={orgId} /> : <Operations orgId={orgId} />}
      </Suspense>
    </section>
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
