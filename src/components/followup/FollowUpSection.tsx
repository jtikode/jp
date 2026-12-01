import { getSession } from "@/lib/session";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { loadPaymentTimeline, toFollowUpRecord, type TimelineItem } from "@/lib/collections";
import { followUpState, formatDayKey, formatStamp, istDateKey, outcomeLabel, stepLabel } from "@/lib/followUp";
import { oldestUnpaidBill } from "@/lib/dueAge";
import { Card } from "@/components/ui/Card";
import { DueBadge } from "@/components/followup/DueBadge";
import { FollowUpForm } from "@/components/followup/FollowUpForm";
import { FollowUpStatusPill, FollowUpTracker, followUpDateLine } from "@/components/followup/FollowUpSummary";

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * A party's payment colour, follow-up steps, update form and shared history.
 * For staff only: it checks the staff session itself and renders nothing for
 * anyone else.
 */
export async function FollowUpSection({ storeId }: { storeId: string }) {
  const session = await getSession();
  const role = session.role;
  if (!session.userId || !session.orgId || !role) return null;

  const db = getOrgScopedDb(session.orgId);
  const [ledger, timeline] = await Promise.all([
    db.ledgerEntry.findMany({ where: { storeId }, select: { invoiceDate: true, outstandingAmount: true } }),
    loadPaymentTimeline(session.orgId, storeId),
  ]);
  const outstanding = ledger.reduce((sum, e) => sum + Number(e.outstandingAmount), 0);
  const oldest = oldestUnpaidBill(ledger);
  const state = followUpState(timeline.followUps.map(toFollowUpRecord), oldest);
  const hasDues = Math.round(outstanding) > 0;

  const items: TimelineItem[] = [
    ...timeline.followUps.map((f) => {
      const r = toFollowUpRecord(f);
      return {
        id: f.id,
        at: r.createdAt,
        who: `${r.userName} (${f.userRole.toLowerCase()})`,
        title: r.step === "NOTE" ? "Note" : `${stepLabel(r.step)}: ${outcomeLabel(r.outcome)}`,
        lines: [
          r.promisedDate ? `Promised${r.amount ? ` ${rupees(r.amount)}` : ""} by ${formatDayKey(r.promisedDate)}` : "",
          r.outcome === "PAYMENT_RECEIVED" && r.amount ? `Amount told: ${rupees(r.amount)} (check MARG)` : "",
          r.note ?? "",
          r.nextFollowUp ? `Next follow-up ${formatDayKey(r.nextFollowUp)}` : "",
          `Outstanding in app then: ${rupees(r.balanceAtEntry)}`,
        ].filter(Boolean),
      };
    }),
    ...timeline.calls.map((c) => ({
      id: c.id,
      at: c.contactDate.toISOString(),
      who: c.user.name,
      title: "Telecaller call log",
      lines: [
        c.paymentPromise ? `Payment promise: ${c.paymentPromise}` : "",
        c.collectionAmount != null ? `Collection noted: ${rupees(Number(c.collectionAmount))}` : "",
        c.noPaymentReason ? `No payment: ${c.noPaymentReason}` : "",
        c.complaintNotes ? `Complaint: ${c.complaintNotes}` : "",
      ].filter(Boolean),
    })),
    ...timeline.visits.map((v) => ({
      id: v.id,
      at: v.visitDate.toISOString(),
      who: v.user.name,
      title: "Salesman visit log",
      lines: [v.collectionAmount != null ? `Collection noted: ${rupees(Number(v.collectionAmount))}` : "", v.notes ?? ""].filter(Boolean),
    })),
    ...timeline.reports.map((p) => ({
      id: p.id,
      at: p.createdAt.toISOString(),
      who: "Shop (app)",
      title: `Shop reported a payment of ${rupees(Number(p.amount))} (${p.verified ? "verified" : "not verified"})`,
      lines: [p.invoiceNos.length ? `Bills: ${p.invoiceNos.join(", ")}` : "", p.utr ? `UTR ${p.utr}` : ""].filter(Boolean),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900">Payment follow-up</h2>
        {hasDues && <DueBadge oldestBill={oldest} />}
      </div>

      {hasDues ? (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <FollowUpStatusPill state={state} />
            <span className="text-xs text-slate-600">{followUpDateLine(state)}</span>
          </div>
          <FollowUpTracker state={state} />
          {state.status === "BROKEN" && (
            <p className="rounded-lg bg-red-50 p-2 text-xs text-red-800">
              The promised date has passed and money is still outstanding in the app. Check MARG before calling it a missed payment.
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-500">No outstanding in the app for this party.</p>
      )}

      {role === "WAREHOUSE" ? (
        <p className="mt-3 text-xs text-slate-500">You can read updates. Admin, salesman and telecaller logins can add them.</p>
      ) : (
        <details className="mt-3 rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-blue-700">Add an update</summary>
          <div className="mt-3">
            <FollowUpForm storeId={storeId} role={role} today={istDateKey()} />
          </div>
        </details>
      )}

      <h3 className="mt-4 text-sm font-bold text-slate-700">History ({items.length})</h3>
      {items.length === 0 ? (
        <p className="mt-1 text-sm text-slate-500">No updates yet.</p>
      ) : (
        <ol className="mt-2 space-y-3 border-l-2 border-slate-200 pl-3">
          {items.map((i) => (
            <li key={i.id}>
              <p className="text-sm font-semibold text-slate-900">{i.title}</p>
              <p className="text-xs text-slate-500">
                {i.who} · {formatStamp(i.at)}
              </p>
              {i.lines.map((line, n) => (
                <p key={n} className="whitespace-pre-wrap break-words text-sm text-slate-700">
                  {line}
                </p>
              ))}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
