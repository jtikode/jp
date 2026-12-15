import { MONTHS, type Cell, type NamedCells, type SalesStats, type SeriesMonth } from "@/lib/salesStats";

// Figures for the admin "Sales reports" tab, worked out from the owner's JP STATS
// workbook (see salesStats.ts). Pure functions: no database, no page code.

export const sum = (xs: (number | null | undefined)[]) => xs.reduce<number>((a, b) => a + (b ?? 0), 0);

/** Rupees in the words the owner uses: crore, lakh, or plain rupees. */
export function money(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)} cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(1)} lakh`;
  return `${sign}₹${Math.round(a).toLocaleString("en-IN")}`;
}
/** Short axis labels: 45L, 1.2cr. */
export function moneyShort(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e7) return `${(n / 1e7).toFixed(a >= 1e8 ? 0 : 1)}cr`;
  if (a >= 1e5) return `${Math.round(n / 1e5)}L`;
  if (a >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(Math.round(n));
}
export const moneyDelta = (n: number) => (n > 0 ? `+${money(n)}` : money(n));
export const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** Change from `from` to `to` in percent, or null when `from` is zero. */
export function change(to: number, from: number): number | null {
  return from ? (to / from - 1) * 100 : null;
}
export function signed(p: number | null, digits = 1): string {
  if (p == null) return "-";
  return `${p > 0 ? "+" : ""}${p.toFixed(digits)}%`;
}

export const SERIES_LABEL: Record<string, string> = {
  JP: "JP (retail)",
  DKT: "DKT (super distribution)",
  M: "M (super distribution)",
  AT: "AT (super distribution)",
  HLL: "HLL (Moods)",
  OTC: "OTC (Cipla OTC)",
  RET: "RET (returns series)",
  Z: "Z (nil-value bills)",
  OTHER: "Credit notes / returns",
};
export const seriesLabel = (s: string) => SERIES_LABEL[s] ?? `Series ${s}`;

export function seriesMonths(stats: SalesStats, fy: string): SeriesMonth[] {
  return stats.series.find((s) => s.fy === fy)?.months ?? [];
}
/** Total sale per month from the bill-series sheets (null where there is no data). */
export function monthTotals(stats: SalesStats, fy: string): (number | null)[] {
  const out: (number | null)[] = Array(12).fill(null);
  for (const m of seriesMonths(stats, fy)) out[m.m] = m.total.total;
  return out;
}
/** Months (0 = April) that have data in a financial year's bill-series sheet. */
export const monthsWithData = (stats: SalesStats, fy: string) => seriesMonths(stats, fy).map((m) => m.m).sort((a, b) => a - b);

export const prevFy = (fy: string) => {
  const y = Number(fy.slice(0, 4)) - 1;
  return `${y}-${String(y + 1).slice(2)}`;
};
export const monthLabel = (fy: string, m: number) => {
  const startYear = Number(fy.slice(0, 4));
  const year = m >= 9 ? startYear + 1 : startYear;
  return `${MONTHS[m]} ${String(year).slice(2)}`;
};

// ---------- 1. yearly sales ----------
export interface YearRow {
  fy: string;
  total: number;
  months: number;
  cash?: number;
  credit?: number;
  dkt?: number;
  jp?: number;
  purchase?: number;
  growth: number | null;
  /** Where the number comes from, shown in small print. */
  source: "monthly sheet" | "bill-series sheet" | "owner's yearly summary";
}

export function yearlyRows(stats: SalesStats): YearRow[] {
  const rows: YearRow[] = [];
  for (const r of stats.ratio.filter((x) => x.sale && Number(x.fy.slice(0, 4)) < 2019).sort((a, b) => a.fy.localeCompare(b.fy))) {
    rows.push({ fy: r.fy, total: (r.sale ?? 0) * 1e5, months: 12, purchase: r.purchase ? r.purchase * 1e5 : undefined, growth: null, source: "owner's yearly summary" });
  }
  for (const y of stats.years) {
    const total = sum(y.months.map((m) => m.total));
    rows.push({ fy: y.fy, total, months: y.months.filter((m) => m.total).length, cash: sum(y.months.map((m) => m.cash)), credit: sum(y.months.map((m) => m.credit)), dkt: sum(y.months.map((m) => m.dkt)), jp: sum(y.months.map((m) => m.jp)), purchase: sum(y.months.map((m) => m.purchase)) || undefined, growth: null, source: "monthly sheet" });
  }
  for (const s of stats.series.filter((x) => x.fy > "2024-25")) {
    const total = sum(s.months.map((m) => m.total.total));
    const cash = sum(s.months.map((m) => m.total.cashSales));
    const line = (k: string) => sum(s.months.map((m) => m.rows.find((r) => r.series === k)?.total));
    rows.push({ fy: s.fy, total, months: s.months.length, cash, credit: total - cash, dkt: line("DKT"), jp: line("JP"), growth: null, source: "bill-series sheet" });
  }
  rows.sort((a, b) => a.fy.localeCompare(b.fy));
  // Growth compares only months that both years have, so a part year (or a sheet with a missing
  // month) is measured like for like.
  const byMonth = (fy: string): (number | null)[] => {
    const y = stats.years.find((x) => x.fy === fy);
    if (y) return MONTHS.map((_, m) => y.months.find((x) => x.m === m)?.total ?? null);
    return monthTotals(stats, fy);
  };
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    if (!prev) return;
    if (r.source === "owner's yearly summary" || prev.source === "owner's yearly summary") {
      r.growth = change(r.total, prev.total);
      return;
    }
    const a = byMonth(r.fy), b = byMonth(prev.fy);
    const both = MONTHS.map((_, m) => m).filter((m) => a[m] && b[m]);
    r.growth = both.length ? change(sum(both.map((m) => a[m])), sum(both.map((m) => b[m]))) : null;
  });
  return rows;
}

// ---------- 2. this year against last year ----------
export interface MonthCompare {
  m: number;
  cur: number | null;
  prev: number | null;
  prev2: number | null;
}
export function monthCompare(stats: SalesStats): { fy: string; rows: MonthCompare[] } {
  const fy = stats.latestFy;
  const cur = monthTotals(stats, fy), prev = monthTotals(stats, prevFy(fy)), prev2 = monthTotals(stats, prevFy(prevFy(fy)));
  return { fy, rows: MONTHS.map((_, m) => ({ m, cur: cur[m], prev: prev[m], prev2: prev2[m] })) };
}

// ---------- 3. business lines ----------
export interface LineRow {
  series: string;
  cur: number;
  prev: number;
  bills: number;
  items: number;
  qty: number;
  share: number;
}
export function businessLines(stats: SalesStats): { months: number[]; rows: LineRow[]; total: number; prevTotal: number; together: { cur: number; prev: number } } {
  const fy = stats.latestFy;
  const months = monthsWithData(stats, fy);
  const curM = seriesMonths(stats, fy).filter((m) => months.includes(m.m));
  const prevM = seriesMonths(stats, prevFy(fy)).filter((m) => months.includes(m.m));
  const keys = [...new Set([...curM, ...prevM].flatMap((m) => m.rows.map((r) => r.series)))];
  const total = sum(curM.map((m) => m.total.total));
  const rows = keys.map((series) => {
    const get = (ms: SeriesMonth[]) => ms.flatMap((m) => m.rows.filter((r) => r.series === series));
    const c = get(curM);
    return { series, cur: sum(c.map((r) => r.total)), prev: sum(get(prevM).map((r) => r.total)), bills: sum(c.map((r) => r.bills)), items: sum(c.map((r) => r.items)), qty: sum(c.map((r) => r.qty)), share: total ? (sum(c.map((r) => r.total)) / total) * 100 : 0 };
  });
  rows.sort((a, b) => b.cur - a.cur);
  // JP and the newer series (AT, HLL, OTC) together: those were billed under JP before they got their own series.
  const family = ["JP", "AT", "HLL", "OTC"];
  const together = { cur: sum(rows.filter((r) => family.includes(r.series)).map((r) => r.cur)), prev: sum(rows.filter((r) => family.includes(r.series)).map((r) => r.prev)) };
  return { months, rows, total, prevTotal: sum(prevM.map((m) => m.total.total)), together };
}
/** Monthly sale by business line for the stacked chart: the biggest four lines, the rest together. */
export function lineMonthly(stats: SalesStats, top: string[]): { labels: string[]; parts: { name: string; values: number[] }[] } {
  const fy = stats.latestFy;
  const ms = seriesMonths(stats, fy);
  const parts = [...top, "Others"].map((name) => ({ name, values: ms.map(() => 0) }));
  ms.forEach((m, i) => {
    for (const r of m.rows) {
      const k = top.indexOf(r.series);
      parts[k >= 0 ? k : top.length].values[i] += r.total;
    }
  });
  return { labels: ms.map((m) => monthLabel(fy, m.m)), parts: parts.filter((p) => p.values.some((v) => v !== 0)) };
}

// ---------- 4. cash, credit and returns ----------
export interface CashRow {
  fy: string;
  cash: number;
  credit: number;
  returns: number;
  months: number;
  cashShare: number;
  returnPct: number;
}
export function cashRows(stats: SalesStats): CashRow[] {
  return stats.series.map((s) => {
    const cash = sum(s.months.map((m) => m.total.cashSales));
    const credit = sum(s.months.map((m) => m.total.creditSales));
    const returns = sum(s.months.map((m) => m.total.returns));
    return { fy: s.fy, cash, credit, returns, months: s.months.length, cashShare: cash + credit ? (cash / (cash + credit)) * 100 : 0, returnPct: cash + credit ? (returns / (cash + credit)) * 100 : 0 };
  });
}
export function returnsMonthly(stats: SalesStats, fy: string): (number | null)[] {
  const out: (number | null)[] = Array(12).fill(null);
  for (const m of seriesMonths(stats, fy)) {
    const sales = m.total.cashSales + m.total.creditSales;
    out[m.m] = sales ? (m.total.returns / sales) * 100 : null;
  }
  return out;
}
export function cashMonthly(stats: SalesStats, fy: string): (number | null)[] {
  const out: (number | null)[] = Array(12).fill(null);
  for (const m of seriesMonths(stats, fy)) {
    const sales = m.total.cashSales + m.total.creditSales;
    out[m.m] = sales ? (m.total.cashSales / sales) * 100 : null;
  }
  return out;
}

// ---------- 5. routes ----------
const NOT_A_ROUTE = new Set(["DKT", "MOREPEN", "OTC", "AMBITECH", "SALESMAN", "ZMED MANOR"]);
export interface RouteRow {
  name: string;
  cur: number;
  prev: number;
  last3: number;
  last3prev: number;
  spark: (number | null)[];
  isLine: boolean;
}
// A route that was split in two in the sheets (PACHGAON and PACH2) is counted as one.
const ROUTE_ALIAS: Record<string, string> = { PACH2: "PACHGAON" };
function mergeRoutes(rows: NamedCells[]): NamedCells[] {
  const map = new Map<string, NamedCells>();
  for (const r of rows) {
    const name = ROUTE_ALIAS[r.name] ?? r.name;
    const e = map.get(name) ?? { name, cells: Array(12).fill(null) as (Cell | null)[] };
    r.cells.forEach((c, m) => {
      if (!c) return;
      const p = e.cells[m];
      e.cells[m] = p ? [(p[0] ?? 0) + (c[0] ?? 0), (p[1] ?? 0) + (c[1] ?? 0), p[2] + c[2]] : c;
    });
    map.set(name, e);
  }
  return [...map.values()];
}
export function routeRows(stats: SalesStats): { fy: string; months: number[]; rows: RouteRow[]; total: number; prevTotal: number } {
  const fy = stats.latestFy;
  const cur = mergeRoutes(stats.routes.find((r) => r.fy === fy)?.rows ?? []);
  const prev = mergeRoutes(stats.routes.find((r) => r.fy === prevFy(fy))?.rows ?? []);
  const months = [...Array(12).keys()].filter((m) => cur.some((r) => r.cells[m] && r.cells[m]![2]));
  const last3 = months.slice(-3);
  const amount = (e: NamedCells | undefined, ms: number[]) => sum(ms.map((m) => e?.cells[m]?.[2]));
  const names = [...new Set([...cur.map((r) => r.name), ...prev.map((r) => r.name)])];
  const rows = names.map((name) => {
    const c = cur.find((r) => r.name === name), p = prev.find((r) => r.name === name);
    const spark = [...Array(12).keys()].map((m) => p?.cells[m]?.[2] ?? null).concat(months.length ? [...Array(12).keys()].map((m) => (months.includes(m) ? (c?.cells[m]?.[2] ?? 0) : null)) : []);
    return { name, cur: amount(c, months), prev: amount(p, months), last3: amount(c, last3), last3prev: amount(p, last3), spark, isLine: NOT_A_ROUTE.has(name) };
  });
  rows.sort((a, b) => b.cur - a.cur);
  return { fy, months, rows, total: sum(rows.map((r) => r.cur)), prevTotal: sum(rows.map((r) => r.prev)) };
}

// ---------- 6/7. parties ----------
export function gpSummary(stats: SalesStats) {
  return stats.gp.map((g) => {
    const bill = sum(g.rows.map((p) => p.bill)), gp = sum(g.rows.map((p) => p.gp)), disc = sum(g.rows.map((p) => p.disc));
    return { fy: g.fy, parties: g.rows.length, bill, gp, disc, gpPct: bill ? (gp / bill) * 100 : 0 };
  });
}
export function gpByCity(rows: SalesStats["gp"][number]["rows"]) {
  const m = new Map<string, { bill: number; gp: number; n: number }>();
  for (const p of rows) {
    const k = p.city.toUpperCase() || "(none)";
    const e = m.get(k) ?? { bill: 0, gp: 0, n: 0 };
    e.bill += p.bill; e.gp += p.gp; e.n += 1;
    m.set(k, e);
  }
  return [...m.entries()].map(([city, e]) => ({ city, ...e, pct: e.bill ? (e.gp / e.bill) * 100 : 0 })).sort((a, b) => b.bill - a.bill);
}

// ---------- 8. companies ----------
export interface CompanyRow {
  name: string;
  qty: number;
  free: number;
  amount: number;
  share: number;
  freePct: number;
  months: (number | null)[];
  before?: number;
}
export function companyRows(stats: SalesStats): { fy: string; rows: CompanyRow[]; total: number } {
  const set = stats.companies[0];
  const total = sum(set.rows.flatMap((r) => r.cells.map((c) => c?.[2])));
  const old = stats.years.find((y) => y.fy === "2023-24")?.companies ?? [];
  const rows = set.rows.map((r) => {
    const amount = sum(r.cells.map((c) => c?.[2]));
    const qty = sum(r.cells.map((c) => c?.[0])), free = sum(r.cells.map((c) => c?.[1]));
    const o = old.find((c) => c.name.trim().toUpperCase() === r.name.trim().toUpperCase());
    return { name: r.name, qty, free, amount, share: total ? (amount / total) * 100 : 0, freePct: qty ? (free / qty) * 100 : 0, months: r.cells.map((c) => (c ? c[2] : null)), before: o ? sum(o.amounts) : undefined };
  });
  rows.sort((a, b) => b.amount - a.amount);
  return { fy: set.fy, rows: rows.filter((r) => r.amount !== 0 || r.qty !== 0), total };
}

// ---------- 9/10. purchase, debtors, creditors ----------
export function purchaseRows(stats: SalesStats) {
  return stats.years
    .filter((y) => y.months.some((m) => m.purchase))
    .map((y) => ({
      fy: y.fy,
      months: MONTHS.map((_, m) => {
        const r = y.months.find((x) => x.m === m);
        return { m, sale: r?.total ?? null, purchase: r?.purchase ?? null };
      }),
    }));
}
export function moneyMonths(stats: SalesStats) {
  const y = [...stats.years].reverse().find((x) => x.months.some((m) => m.debtors));
  if (!y) return null;
  return { fy: y.fy, rows: y.months.filter((m) => m.debtors || m.creditors || m.closing).sort((a, b) => a.m - b.m) };
}

// ---------- 11. free quantity ----------
export function freeByMonth(stats: SalesStats, fy: string): (number | null)[] {
  const rows = stats.routes.find((r) => r.fy === fy)?.rows ?? [];
  return MONTHS.map((_, m) => {
    const cells = rows.map((r) => r.cells[m]).filter((c): c is Cell => !!c);
    const q = sum(cells.map((c) => c[0])), f = sum(cells.map((c) => c[1]));
    return q ? (f / q) * 100 : null;
  });
}
export function freeTotals(stats: SalesStats, fy: string) {
  const rows = stats.routes.find((r) => r.fy === fy)?.rows ?? [];
  const cells = rows.flatMap((r) => r.cells).filter((c): c is Cell => !!c);
  const q = sum(cells.map((c) => c[0])), f = sum(cells.map((c) => c[1]));
  return { qty: q, free: f, pct: q ? (f / q) * 100 : 0 };
}
