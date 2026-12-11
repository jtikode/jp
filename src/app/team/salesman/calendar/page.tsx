import Link from "next/link";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import {
  getStartOfIstDayUtc,
  getEndOfIstDayUtc,
  getStartOfIstMonthUtc,
  getEndOfIstMonthUtc,
  getIstDateParts,
  getIstNow,
  addIstMonths,
  getIstMonthKey,
} from "@/lib/istTime";
import { Card } from "@/components/ui/Card";
import { DCRCalendarGrid } from "@/components/calendar/DCRCalendarGrid";
import { buildMonthCells } from "@/lib/dcrCalendar";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { getLang } from "@/lib/langCookie";
import { t } from "@/lib/i18n";

export default async function CalendarPage() {
  const session = await requireRole(["SALESMAN"]);
  const userId = session.userId as string;
  const db = getOrgScopedDb(session.orgId as string);
  const lang = await getLang();

  const today = new Date();
  const monthStart = getStartOfIstMonthUtc(today);
  const monthEnd = getEndOfIstMonthUtc(today);
  const daysInMonth = getIstDateParts(monthEnd).day;
  // Monday-first grid: convert Sunday=0 to 0=Monday..6=Sunday
  const leadingBlanks = (getIstNow(monthStart).dayOfWeek + 6) % 7;
  const { year: istYear, month: istMonth } = getIstDateParts(today);

  const [todayOrders, monthOrders, target] = await Promise.all([
    db.visit.aggregate({
      where: { userId, visitDate: { gte: getStartOfIstDayUtc(today), lte: getEndOfIstDayUtc(today) } },
      _sum: { orderAmount: true },
    }),
    db.visit.aggregate({
      where: { userId, visitDate: { gte: monthStart, lte: monthEnd } },
      _sum: { orderAmount: true },
    }),
    db.target.findUnique({
      where: {
        userId_periodMonth_periodYear: {
          userId,
          periodMonth: istMonth + 1,
          periodYear: istYear,
        },
      },
    }),
  ]);

  const todayOrderAmount = Number(todayOrders._sum.orderAmount ?? 0);
  const monthOrderAmount = Number(monthOrders._sum.orderAmount ?? 0);
  const todayTarget = Number(target?.todayTarget ?? 0);
  const monthlyTarget = Number(target?.monthlyTarget ?? 0);

  // Last 3 years (36 months) of this salesman's own history, fetched in one
  // query and bucketed in JS rather than 36 separate month-by-month queries.
  const threeYearsAgo = getStartOfIstMonthUtc(addIstMonths(today, -35));
  const historyVisits = await db.visit.findMany({
    where: { userId, visitDate: { gte: threeYearsAgo } },
    select: { visitDate: true, orderAmount: true, collectionAmount: true, hasOrder: true },
  });

  const monthlyBuckets = new Map<
    string,
    { label: string; visits: number; productive: number; orderAmount: number; collection: number }
  >();
  for (let i = 0; i < 36; i++) {
    const d = addIstMonths(today, -i);
    const key = getIstMonthKey(d);
    monthlyBuckets.set(key, {
      label: d.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" }),
      visits: 0,
      productive: 0,
      orderAmount: 0,
      collection: 0,
    });
  }
  for (const v of historyVisits) {
    const key = getIstMonthKey(v.visitDate);
    const bucket = monthlyBuckets.get(key);
    if (!bucket) continue;
    bucket.visits += 1;
    if (v.hasOrder) bucket.productive += 1;
    bucket.orderAmount += Number(v.orderAmount ?? 0);
    bucket.collection += Number(v.collectionAmount ?? 0);
  }
  const historyRows = [...monthlyBuckets.values()];

  const cells = await buildMonthCells(db, userId, monthStart, monthEnd, today, daysInMonth);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link
        href="/team/salesman/dashboard"
        className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-900"
      >
        ← {t(lang, "nav_home")}
      </Link>

      <Card>
        <h1 className="mb-4 text-lg font-bold text-slate-900">
          {t(lang, "daily_call_report")} —{" "}
          {monthStart.toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}
        </h1>
        <DCRCalendarGrid cells={cells} leadingBlanks={leadingBlanks} />
      </Card>

      <Card>
        <h2 className="mb-4 text-lg font-bold text-slate-900">{t(lang, "target_progress")}</h2>
        <div className="flex flex-col gap-4">
          <ProgressBar
            label={t(lang, "today")}
            achieved={todayOrderAmount}
            target={todayTarget}
            pctSuffix={t(lang, "of_target")}
          />
          <ProgressBar
            label={t(lang, "this_month")}
            achieved={monthOrderAmount}
            target={monthlyTarget}
            pctSuffix={t(lang, "of_target")}
          />
        </div>
      </Card>

      <Card className="overflow-x-auto">
        <h2 className="mb-1 text-lg font-bold text-slate-900">{t(lang, "three_year_history")}</h2>
        <p className="mb-4 text-sm text-slate-500">{t(lang, "monthly_numbers_recent")}</p>
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-4">{t(lang, "month")}</th>
              <th className="py-2 pr-4">{t(lang, "visits")}</th>
              <th className="py-2 pr-4">{t(lang, "productive")}</th>
              <th className="py-2 pr-4">{t(lang, "order_amt")}</th>
              <th className="py-2 pr-4">{t(lang, "collected")}</th>
            </tr>
          </thead>
          <tbody>
            {historyRows.map((row) => (
              <tr key={row.label} className="border-b border-slate-100">
                <td className="py-2 pr-4 font-medium text-slate-900">{row.label}</td>
                <td className="py-2 pr-4 text-slate-600">{row.visits}</td>
                <td className="py-2 pr-4 text-slate-600">{row.productive}</td>
                <td className="py-2 pr-4 text-slate-600">
                  ₹{row.orderAmount.toLocaleString("en-IN")}
                </td>
                <td className="py-2 pr-4 text-slate-600">
                  ₹{row.collection.toLocaleString("en-IN")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
