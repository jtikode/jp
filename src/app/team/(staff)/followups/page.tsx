import type { Metadata } from "next";
import { requireRole } from "@/lib/permissions";
import { loadDueParties } from "@/lib/collections";
import { dueColourLabels } from "@/lib/dueAge";
import { FollowUpBoard } from "@/components/followup/FollowUpBoard";
import { DataAsOf } from "@/components/followup/DataAsOf";

export const metadata: Metadata = { title: "Payment Follow-up | J P Traders", robots: { index: false, follow: false } };

export const dynamic = "force-dynamic";

export default async function FollowUpsPage() {
  const session = await requireRole(["ADMIN", "SALESMAN", "TELECALLER", "WAREHOUSE"]);
  const data = await loadDueParties(session.orgId);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Payment follow-up</h1>
        <p className="text-sm text-slate-600">
          Salesman visit → office WhatsApp → office call the following week → owner. A shop that promised a date is left until that date.
        </p>
      </div>
      <DataAsOf data={data} />
      <FollowUpBoard parties={data.parties} colourLabels={dueColourLabels()} myUserId={session.userId} />
    </div>
  );
}
