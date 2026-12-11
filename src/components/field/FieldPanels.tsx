import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { ReminderDoneButton } from "@/components/field/ReminderDoneButton";
import type { MarkRow, PersonStats, ReminderRow } from "@/lib/fieldStats";
import { clsx } from "@/lib/clsx";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const KIND = { PAYMENT: "Payment", ORDER: "Order", ISSUE: "Pending issue" } as const;
const when = (d: Date) =>
  d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const dayLabel = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const mapLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;

export function StatTile({ label, value, tone }: { label: string; value: string | number; tone?: "good" | "warn" | "bad" }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={clsx("text-xl font-bold tabular-nums", tone === "bad" ? "text-red-700" : tone === "warn" ? "text-amber-700" : tone === "good" ? "text-green-700" : "text-slate-900")}>{value}</p>
    </div>
  );
}

export function PersonTiles({ p }: { p: PersonStats }) {
  const coverage = p.partiesOnRoutes ? Math.round((p.partiesVisited / p.partiesOnRoutes) * 100) : 0;
  return (
    <div className="grid grid-cols-2 gap-2">
      <StatTile label="Parties visited" value={`${p.partiesVisited} of ${p.partiesOnRoutes} (${coverage}%)`} tone="good" />
      <StatTile label="Visits, person met" value={p.visitsMet} tone="good" />
      <StatTile label="Visits, person not met" value={p.visitsNotMet} tone={p.visitsNotMet ? "warn" : undefined} />
      <StatTile label="Orders booked" value={`${p.ordersBooked} · ${inr(p.ordersValue)}`} />
      <StatTile label="Follow-ups made / done" value={`${p.followUpsMade} / ${p.followUpsDone}`} />
      <StatTile label="Follow-ups open / overdue" value={`${p.followUpsOpen} / ${p.followUpsOverdue}`} tone={p.followUpsOverdue ? "bad" : undefined} />
    </div>
  );
}

export function NotMetList({ marks, showPerson }: { marks: MarkRow[]; showPerson: boolean }) {
  const rows = marks.filter((m) => m.outcome === "NOT_MET");
  return (
    <Card>
      <h2 className="mb-1 text-base font-bold text-slate-900">Visited, person not met</h2>
      <p className="mb-3 text-xs text-slate-500">Each one has the place the salesman stood at, tap to open it on the map.</p>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">None this month.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.slice(0, 100).map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <Link href={`/team/outstanding/party/${m.storeId}`} className="font-semibold text-blue-800 underline decoration-blue-200 underline-offset-2">
                  {m.storeName}
                </Link>
                <span className="block text-xs text-slate-500">
                  {showPerson ? `${m.userName} · ` : ""}
                  {when(m.at)}
                  {m.accuracy != null ? ` · ±${Math.round(m.accuracy)} m` : ""}
                </span>
              </span>
              {m.latitude != null && m.longitude != null ? (
                <a href={mapLink(m.latitude, m.longitude)} target="_blank" rel="noopener" className="shrink-0 rounded-md bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">
                  See place
                </a>
              ) : (
                <span className="shrink-0 text-xs text-slate-400">no place</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ReminderList({
  reminders,
  showPerson,
  canClose,
  title,
}: {
  reminders: ReminderRow[];
  showPerson: boolean;
  /** Admin: every open one can be closed. Salesman: pass a predicate-free false and rely on his own Home screen. */
  canClose: (r: ReminderRow) => boolean;
  title: string;
}) {
  return (
    <Card>
      <h2 className="mb-3 text-base font-bold text-slate-900">{title}</h2>
      {reminders.length === 0 ? (
        <p className="text-sm text-slate-400">Nothing here.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {reminders.map((r) => (
            <li key={r.id} className="py-2 text-sm">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <Link href={`/team/outstanding/party/${r.storeId}`} className="font-semibold text-blue-800 underline decoration-blue-200 underline-offset-2">
                    {r.storeName}
                  </Link>
                  <span className="block text-xs text-slate-500">
                    {KIND[r.kind]} · {r.handler === "OFFICE" ? "for the office" : "salesman himself"} · {r.status === "DONE" ? "was due" : r.overdue ? "OVERDUE since" : "due"} {dayLabel(r.dueDate)}
                    {showPerson ? ` · by ${r.userName}` : ""}
                  </span>
                </span>
                {r.status === "DONE" ? (
                  <span className="shrink-0 rounded-md bg-green-50 px-2 py-1 text-xs font-semibold text-green-700">Done</span>
                ) : canClose(r) ? (
                  <ReminderDoneButton id={r.id} />
                ) : (
                  <span className={clsx("shrink-0 rounded-md px-2 py-1 text-xs font-semibold", r.overdue ? "bg-red-50 text-red-700" : "bg-violet-50 text-violet-700")}>Open</span>
                )}
              </div>
              <p className="mt-0.5 break-words text-slate-700">{r.note}</p>
              {r.status === "DONE" && r.doneAt && (
                <p className="text-xs text-slate-400">
                  Closed {when(r.doneAt)}
                  {r.doneByName ? ` by ${r.doneByName}` : ""}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function MonthPicker({ action, monthKey, extra }: { action: string; monthKey: string; extra?: React.ReactNode }) {
  return (
    <form action={action} method="get" className="flex items-end gap-2">
      <label className="text-xs font-medium text-slate-600">
        Month
        <input type="month" name="month" defaultValue={monthKey} className="mt-1 block min-h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900" />
      </label>
      {extra}
      <button type="submit" className="min-h-10 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white">
        Show
      </button>
    </form>
  );
}
