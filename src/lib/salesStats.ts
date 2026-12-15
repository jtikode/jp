import { db } from "@/lib/db";

// The owner's sales statistics (from the JP STATS workbook) shown on the admin
// dashboard "Sales reports" tab. All of it is kept in the database, inside the
// business snapshot row under `salesStats`, never in this repository.
// It is loaded by scripts/data-update/stats-import.ts.

/** Month index in a financial year: 0 = April ... 11 = March. */
export const MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"] as const;

/** [quantity, free quantity, amount]; a number is null where the file has none. */
export type Cell = [number | null, number | null, number];

export interface YearMonth {
  m: number;
  cash?: number;
  credit?: number;
  /** JP's own sale (without DKT). */
  jp?: number;
  dkt?: number;
  morepen?: number;
  total?: number;
  purchase?: number;
  creditors?: number;
  debtors?: number;
  closing?: number;
}

export interface SeriesRow {
  /** Bill series: JP, DKT, M, AT, HLL, OTC, RET, Z, or OTHER (credit notes). */
  series: string;
  cashSales: number;
  creditSales: number;
  /** Sales returns (cash and credit together), as a positive number. */
  returns: number;
  total: number;
  bills: number;
  items: number;
  qty: number;
}

export interface SeriesMonth {
  m: number;
  rows: SeriesRow[];
  total: SeriesRow;
}

export interface NamedCells {
  name: string;
  cells: (Cell | null)[];
}

export interface GpParty {
  code: number;
  name: string;
  city: string;
  bill: number;
  disc: number;
  gp: number;
}

export interface SalesStats {
  /** Plain-words note on where the figures come from and how far they go. */
  note: string;
  /** The financial year the daily sheets are up to, e.g. "2026-27". */
  latestFy: string;
  /** Month-wise sheets: 2019-20 to 2024-25, with company columns where the sheet has them. */
  years: { fy: string; months: YearMonth[]; companies: { name: string; amounts: (number | null)[] }[] }[];
  /** Bill-series sheets: 2024-25, 2025-26 and 2026-27. */
  series: { fy: string; months: SeriesMonth[] }[];
  /** Route by month, from the route reports. */
  routes: { fy: string; rows: NamedCells[] }[];
  /** Company by month for 2025-26 (quantity, free quantity, amount). */
  companies: { fy: string; rows: NamedCells[] }[];
  /** Parties of each route for 2024-25, April to February. */
  routeParties: { route: string; qty: number; free: number; amount: number; parties: { name: string; code: number; qty: number; free: number; amount: number }[] }[];
  /** Gross profit by party, 2016-17 to 2018-19. */
  gp: { fy: string; rows: GpParty[] }[];
  /** Latest party list (the period is not written in the file). */
  partyList: { code: number; name: string; amount: number }[];
  /** Yearly summary the owner keeps (rupees in lakh). */
  ratio: { fy: string; sale?: number; purchase?: number; bank?: number; inventory?: number; debtors?: number; creditors?: number; totalAsset?: number; salary?: number; income?: number }[];
}

export async function loadSalesStats(orgId: string): Promise<SalesStats | null> {
  const row = await db.businessSnapshot.findUnique({ where: { orgId } });
  const stats = (row?.content as unknown as { salesStats?: SalesStats } | null)?.salesStats;
  return stats ?? null;
}
