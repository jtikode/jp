import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { loadSeriesCheck, seriesDayLabel, seriesReminderText } from "@/lib/seriesCheck";

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const when = (d: Date) =>
  d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** One line for the dashboard: who has not looked, and whether today is a reminder day. */
export async function SeriesLoginStrip({ orgId }: { orgId: string }) {
  const { rows, since, isReminderDay } = await loadSeriesCheck(orgId);
  if (rows.length === 0) return null;
  const missing = rows.filter((r) => !r.openedSince);

  return (
    <Link
      href="/team/admin/series-logins"
      className={
        isReminderDay
          ? "block rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100"
          : "block rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 hover:bg-slate-50"
      }
    >
      <span className="font-bold">
        {isReminderDay ? "Send series reminders today" : "Series logins"}: {rows.length - missing.length} of {rows.length} opened
        since {seriesDayLabel(since)}
      </span>
      {missing.length > 0 && <span className="block">Not opened: {missing.map((r) => r.name).join(", ")}</span>}
    </Link>
  );
}

/** Each series login with when they last looked and a ready reminder to send. */
export async function SeriesLoginCheck({ orgId }: { orgId: string }) {
  const { rows, since, isReminderDay, updatedAt } = await loadSeriesCheck(orgId);
  if (rows.length === 0) return null;

  return (
    <Card>
      <h2 className="text-lg font-bold text-slate-900">Are they checking?</h2>
      <p className="mb-3 mt-1 text-sm text-slate-600">
        Reminders go on Monday and Thursday{isReminderDay ? " (today)" : ""}. The button opens WhatsApp with the message ready;
        pick the person and send.
      </p>
      <ul className="divide-y divide-slate-100">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">
                {r.name} <span className="font-normal text-slate-500">· {r.series.join(", ")}</span>
              </p>
              <p className="text-xs text-slate-500">
                {rupees(r.total)} from {r.parties} {r.parties === 1 ? "party" : "parties"} ·{" "}
                {r.lastOpened ? `last opened ${when(r.lastOpened)}` : "never opened"}
              </p>
              <p className={`text-xs font-semibold ${r.openedSince ? "text-green-700" : "text-red-700"}`}>
                {r.openedSince ? "Opened" : "Not opened"} since {seriesDayLabel(since)}
              </p>
            </div>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(seriesReminderText(r, updatedAt))}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center rounded-lg bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700"
            >
              Send reminder
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}
