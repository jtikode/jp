// Reads MARG's "Item Wise Sale Analysis" report. Kept free of app imports so the
// loader script can use it too.

export interface YoyPeriod {
  /** ISO dates, both inclusive. */
  from: string;
  to: string;
  /** True when the file does not state its period and we worked it out. */
  assumed?: boolean;
  /** [item name, company, net quantity, net amount before GST] */
  items: [string, string, number, number][];
}

export const itemKey = (name: string) => name.toUpperCase().replace(/\s+/g, " ").trim();

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

const isoFromDmy = (d: string, m: string, y: string) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;

/**
 * Rows as arrays, in the report's column order: name, sale qty, free qty,
 * amount, tax, return qty, return tax, return amount. Returns null when the
 * file is not this report.
 */
export function parseItemWiseReport(rows: unknown[][]): Omit<YoyPeriod, "items"> & { items: [string, number, number][] } | null {
  const top = rows.slice(0, 10).map((r) => String(r?.[0] ?? ""));
  if (!top.some((t) => /ITEM\s+WISE\s+SALE/i.test(t))) return null;
  const period = top.join("\n").match(/PERIOD\s*:\s*(\d{1,2})-(\d{1,2})-(\d{4})\s+TO\s+(\d{1,2})-(\d{1,2})-(\d{4})/i);
  if (!period) return null;

  const header = rows.findIndex((r) => String(r?.[0] ?? "").trim().toUpperCase() === "ITEM NAME");
  if (header < 0) return null;

  const items = new Map<string, [string, number, number]>();
  for (const r of rows.slice(header + 1)) {
    const name = String(r?.[0] ?? "").trim();
    if (!name || /^TOTAL\b/i.test(name)) continue;
    const entry = items.get(itemKey(name)) ?? [name, 0, 0];
    entry[1] += num(r[1]) - num(r[5]);
    entry[2] += num(r[3]) - num(r[7]);
    items.set(itemKey(name), entry);
  }
  return {
    from: isoFromDmy(period[1], period[2], period[3]),
    to: isoFromDmy(period[4], period[5], period[6]),
    items: [...items.values()].map(([n, q, a]) => [n, Math.round(q), Math.round(a)]),
  };
}

/** Financial year the date falls in, by its starting year (April to March). */
export const fyOf = (iso: string) => Number(iso.slice(0, 4)) - (Number(iso.slice(5, 7)) < 4 ? 1 : 0);
