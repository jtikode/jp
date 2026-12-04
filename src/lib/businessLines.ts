import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { billSeries } from "@/lib/billSeries";
import { billAgeDays } from "@/lib/collections";
import { NO_SERIES } from "@/lib/dueAge";
import { loadBusinessSnapshot } from "@/lib/businessSnapshot";

// J P Traders runs separate businesses told apart by bill series. A series not
// listed here (RET, lines without a number) is shown as "Not classified" so the
// total always matches the outstanding upload.
export const BUSINESS_LINES = [
  { key: "retail", label: "Retail", hint: "Medical stores", series: ["JP"] },
  { key: "super", label: "Super distribution", hint: "Supply to distributors", series: ["M", "DKT", "AT"] },
  { key: "otc", label: "Cipla OTC", hint: "Over the counter", series: ["OTC"] },
  { key: "hll", label: "HLL (Moods)", hint: "Moods condoms", series: ["HLL"] },
] as const;

const SERIES_NAMES: Record<string, string> = { M: "Morepen" };

export interface DueFigures {
  outstanding: number;
  over60: number;
  over90: number;
  parties: number;
  bills: number;
}

export interface BusinessLineRow extends DueFigures {
  key: string;
  label: string;
  hint: string;
  /** Per-series split, only for a line made up of more than one series. */
  parts: (DueFigures & { label: string })[];
}

interface Bill {
  storeId: string;
  series: string;
  due: number;
  age: number | null;
}

function figures(bills: Bill[]): DueFigures {
  let outstanding = 0;
  let over60 = 0;
  let over90 = 0;
  for (const b of bills) {
    outstanding += b.due;
    // Credits reduce the net figure but are never "overdue".
    if (b.due <= 0 || b.age == null) continue;
    if (b.age > 60) over60 += b.due;
    if (b.age > 90) over90 += b.due;
  }
  return { outstanding, over60, over90, parties: new Set(bills.map((b) => b.storeId)).size, bills: bills.length };
}

export async function loadBusinessLineOutstanding(orgId: string) {
  const db = getOrgScopedDb(orgId);
  const now = new Date();

  const [entries, lastUpload, snapshot] = await Promise.all([
    db.ledgerEntry.findMany({
      where: { NOT: { outstandingAmount: 0 } },
      select: { storeId: true, invoiceNo: true, invoiceDate: true, outstandingAmount: true },
    }),
    db.importBatch.findFirst({ where: { importType: "OUTSTANDING" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    loadBusinessSnapshot(orgId),
  ]);

  const bills: Bill[] = entries.map((e) => ({
    storeId: e.storeId,
    series: billSeries(e.invoiceNo) ?? NO_SERIES,
    due: Number(e.outstandingAmount),
    age: e.invoiceDate ? billAgeDays(e.invoiceDate, now) : null,
  }));
  const inSeries = (wanted: readonly string[]) => bills.filter((b) => wanted.includes(b.series));

  const rows: BusinessLineRow[] = BUSINESS_LINES.map((line) => ({
    key: line.key,
    label: line.label,
    hint: [line.hint, line.series.join(", "), snapshot?.lineNotes[line.key]].filter(Boolean).join(" · "),
    ...figures(inSeries(line.series)),
    parts:
      line.series.length > 1
        ? line.series.map((s) => ({ label: SERIES_NAMES[s] ? `${SERIES_NAMES[s]} (${s})` : s, ...figures(inSeries([s])) }))
        : [],
  }));

  const known: string[] = BUSINESS_LINES.flatMap((l) => [...l.series]);
  const other = bills.filter((b) => !known.includes(b.series));
  if (other.length > 0) {
    const names = [...new Set(other.map((b) => b.series))];
    rows.push({
      key: "other",
      label: "Not classified",
      hint: "Series not yet placed in a business",
      ...figures(other),
      parts: names.map((s) => ({ label: s, ...figures(inSeries([s])) })).sort((a, b) => b.outstanding - a.outstanding),
    });
  }

  return { rows, total: figures(bills), updatedAt: lastUpload?.createdAt ?? null };
}
