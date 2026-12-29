import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { billSeries } from "@/lib/billSeries";
import { getIstNow, getStartOfIstDayUtc } from "@/lib/istTime";

// The series logins are reminded on Monday and Thursday to look at their
// outstanding and collect it.
const REMINDER_DAYS = new Set([1, 4]);

export interface SeriesCheckRow {
  id: string;
  name: string;
  username: string;
  series: string[];
  lastOpened: Date | null;
  openedSince: boolean;
  total: number;
  parties: number;
}

/** Start (IST) of the latest reminder day before today. */
function previousReminderDay(now: Date): Date {
  let day = getStartOfIstDayUtc(now);
  do {
    day = new Date(day.getTime() - 86_400_000);
  } while (!REMINDER_DAYS.has(getIstNow(day).dayOfWeek));
  return day;
}

export async function loadSeriesCheck(orgId: string) {
  const db = getOrgScopedDb(orgId);
  const now = new Date();
  const since = previousReminderDay(now);

  const [logins, entries, lastUpload] = await Promise.all([
    db.seriesLogin.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    db.ledgerEntry.findMany({
      where: { NOT: { outstandingAmount: 0 } },
      select: { storeId: true, invoiceNo: true, outstandingAmount: true },
    }),
    db.importBatch.findFirst({ where: { importType: "OUTSTANDING" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);

  const rows: SeriesCheckRow[] = logins.map((l) => {
    const wanted = new Set(l.series);
    let total = 0;
    const parties = new Set<string>();
    for (const e of entries) {
      const series = billSeries(e.invoiceNo);
      if (!series || !wanted.has(series)) continue;
      total += Number(e.outstandingAmount);
      parties.add(e.storeId);
    }
    return {
      id: l.id,
      name: l.name,
      username: l.username,
      series: l.series,
      lastOpened: l.lastLoginAt,
      openedSince: l.lastLoginAt != null && l.lastLoginAt >= since,
      total,
      parties: parties.size,
    };
  });

  return { rows, since, isReminderDay: REMINDER_DAYS.has(getIstNow(now).dayOfWeek), updatedAt: lastUpload?.createdAt ?? null };
}

const shortDay = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export function seriesDayLabel(d: Date): string {
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

export function seriesReminderText(row: SeriesCheckRow, updatedAt: Date | null): string {
  return [
    "नमस्कार,",
    `आज आपल्या ${row.series.join(", ")} बिलांची बाकी तपासा आणि वसुली करा.`,
    "",
    `एकूण बाकी: ₹${Math.round(row.total).toLocaleString("en-IN")} (${row.parties} पार्टी)${updatedAt ? `, ${shortDay(updatedAt)} च्या अपडेटनुसार` : ""}`,
    "लिंक: https://app.jpkop.in/series",
    `Username: ${row.username}`,
    "",
    "– जे. पी. ट्रेडर्स",
  ].join("\n");
}
