"use client";

import { DUE_COLOURS, DUE_HEX, type DueColour } from "@/lib/dueAge";

export const rupees = (n: number) => `${n < 0 ? "−" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

export interface BarRow {
  key: string;
  label: string;
  count: number;
  total: number;
  /** Amount in each party colour; these make up the bar. */
  parts: Record<DueColour, number>;
}

export const emptyParts = (): Record<DueColour, number> => ({ red: 0, orange: 0, green: 0, none: 0 });

/** Adds parties into one bar row per key, split by party colour. */
export function toBarRows<T extends { outstanding: number; colour: DueColour }>(
  parties: T[],
  keys: { key: string; label: string }[],
  keyOf: (party: T) => string,
): BarRow[] {
  const rows = new Map(keys.map((k) => [k.key, { ...k, count: 0, total: 0, parts: emptyParts() }]));
  for (const p of parties) {
    const row = rows.get(keyOf(p));
    if (!row) continue;
    row.count += 1;
    row.total += p.outstanding;
    row.parts[p.colour] += p.outstanding;
  }
  return [...rows.values()];
}

/**
 * One horizontal bar per row, all on the same scale, split by party colour. Each
 * row prints its own count and amount; tapping a row filters the list below.
 */
export function ColourBars({
  rows,
  colourLabels,
  selected,
  onSelect,
  unit = "parties",
}: {
  rows: BarRow[];
  colourLabels: Record<DueColour, string>;
  selected?: string | null;
  onSelect?: (key: string | null) => void;
  unit?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <ul className="space-y-1">
      {rows.map((r) => {
        const on = selected === r.key;
        const body = (
          <>
            <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
              <span className="font-semibold text-slate-900">{r.label}</span>
              <span className="text-xs tabular-nums text-slate-600">
                {r.count.toLocaleString("en-IN")} {unit} · {rupees(r.total)}
              </span>
            </span>
            <span className="mt-1 flex h-3 gap-[2px]" style={{ width: `${Math.max(0, (r.total / max) * 100)}%` }}>
              {DUE_COLOURS.filter((c) => r.parts[c] > 0).map((c) => (
                <span
                  key={c}
                  title={`${r.label} · ${colourLabels[c]}: ${rupees(r.parts[c])}`}
                  className="min-w-[2px] last:rounded-r"
                  style={{ backgroundColor: DUE_HEX[c], flexGrow: r.parts[c], flexBasis: 0 }}
                />
              ))}
            </span>
          </>
        );
        return (
          <li key={r.key}>
            {onSelect ? (
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onSelect(on ? null : r.key)}
                className={`block w-full rounded-lg px-2 py-1.5 text-left ${on ? "bg-blue-50 ring-2 ring-blue-600" : "hover:bg-slate-50"}`}
              >
                {body}
              </button>
            ) : (
              <div className="px-2 py-1.5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Colour totals that double as the chart legend and the colour filter. */
export function ColourTiles({
  parties,
  colourLabels,
  selected,
  onSelect,
}: {
  parties: { outstanding: number; colour: DueColour }[];
  colourLabels: Record<DueColour, string>;
  selected: DueColour | "";
  onSelect: (colour: DueColour | "") => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {DUE_COLOURS.map((c) => {
        const mine = parties.filter((p) => p.colour === c);
        if (c === "none" && mine.length === 0) return null;
        const on = selected === c;
        return (
          <button
            key={c}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(on ? "" : c)}
            className={`rounded-xl border-2 bg-white p-3 text-left ${on ? "border-blue-600 ring-2 ring-blue-200" : "border-slate-200 hover:bg-slate-50"}`}
          >
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: DUE_HEX[c] }} />
              {colourLabels[c]}
            </span>
            <span className="mt-1 block text-lg font-bold tabular-nums text-slate-900">{rupees(mine.reduce((s, p) => s + p.outstanding, 0))}</span>
            <span className="block text-xs text-slate-500">{mine.length} parties</span>
          </button>
        );
      })}
    </div>
  );
}
