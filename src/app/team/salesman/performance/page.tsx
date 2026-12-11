import type { Metadata } from "next";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/permissions";
import { loadFieldStats } from "@/lib/fieldStats";
import { MonthPicker, NotMetList, PersonTiles, ReminderList } from "@/components/field/FieldPanels";

export const metadata: Metadata = { title: "My Performance | J P Traders", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// The salesman's own month: parties visited, person-not-met visits (with the
// place), follow-ups left and closed, and orders booked in a party's name.
export default async function SalesmanPerformancePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month } = await searchParams;
  const me = await requireRole(["SALESMAN"]);
  const stats = await loadFieldStats(me.orgId, month, me.userId);
  const mine = stats.people[0];

  return (
    <div className="mx-auto max-w-md space-y-3">
      <Card>
        <h1 className="mb-3 text-lg font-bold text-slate-900">Track my performance</h1>
        <MonthPicker action="/team/salesman/performance" monthKey={stats.monthKey} />
      </Card>
      {mine && <PersonTiles p={mine} />}
      <ReminderList
        title="My follow-ups"
        reminders={stats.reminders}
        showPerson={false}
        canClose={(r) => r.status === "OPEN" && r.handler === "SELF"}
      />
      <NotMetList marks={stats.marks} showPerson={false} />
    </div>
  );
}
