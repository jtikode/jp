import type { Metadata } from "next";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/permissions";
import { loadFieldStats } from "@/lib/fieldStats";
import { MonthPicker, NotMetList, ReminderList } from "@/components/field/FieldPanels";

export const metadata: Metadata = { title: "Field Activity | J P Traders", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// What every salesman did in the month: visits (met / person not met, with the
// place), follow-ups they left for themselves or for the office, and orders booked.
export default async function FieldActivityPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month } = await searchParams;
  const me = await requireRole(["ADMIN"]);
  const stats = await loadFieldStats(me.orgId, month);
  const forOffice = stats.reminders.filter((r) => r.handler === "OFFICE");
  const forSelf = stats.reminders.filter((r) => r.handler === "SELF");

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Card>
        <h1 className="mb-1 text-xl font-bold text-slate-900">Field activity</h1>
        <p className="mb-3 text-sm text-slate-500">Visits, follow-ups and orders booked by each salesman.</p>
        <MonthPicker action="/team/admin/field-activity" monthKey={stats.monthKey} />
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3">Salesman</th>
              <th className="py-2 pr-3">Parties visited</th>
              <th className="py-2 pr-3">Met</th>
              <th className="py-2 pr-3">Not met</th>
              <th className="py-2 pr-3">Follow-ups made / done</th>
              <th className="py-2 pr-3">Open / overdue</th>
              <th className="py-2 pr-3">Orders booked</th>
            </tr>
          </thead>
          <tbody>
            {stats.people.map((p) => (
              <tr key={p.userId} className="border-b border-slate-100">
                <td className="py-2 pr-3 font-semibold text-slate-900">{p.name}</td>
                <td className="py-2 pr-3 tabular-nums">
                  {p.partiesVisited} of {p.partiesOnRoutes}
                </td>
                <td className="py-2 pr-3 tabular-nums">{p.visitsMet}</td>
                <td className="py-2 pr-3 tabular-nums">{p.visitsNotMet}</td>
                <td className="py-2 pr-3 tabular-nums">
                  {p.followUpsMade} / {p.followUpsDone}
                </td>
                <td className={`py-2 pr-3 tabular-nums ${p.followUpsOverdue ? "font-semibold text-red-700" : ""}`}>
                  {p.followUpsOpen} / {p.followUpsOverdue}
                </td>
                <td className="py-2 pr-3 tabular-nums">
                  {p.ordersBooked} · {inr(p.ordersValue)}
                </td>
              </tr>
            ))}
            {stats.people.length === 0 && (
              <tr>
                <td colSpan={7} className="py-4 text-center text-slate-400">
                  No salesmen.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <ReminderList title="Follow-ups for the office" reminders={forOffice} showPerson canClose={(r) => r.status === "OPEN"} />
      <ReminderList title="Follow-ups the salesmen kept for themselves" reminders={forSelf} showPerson canClose={(r) => r.status === "OPEN"} />
      <NotMetList marks={stats.marks} showPerson />
    </div>
  );
}
