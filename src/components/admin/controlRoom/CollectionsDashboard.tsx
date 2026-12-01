"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import type { DueParty, PartyBill } from "@/lib/collections";
import { billSeries } from "@/lib/billSeries";
import { AGE_BUCKETS, NO_SERIES, type DueColour } from "@/lib/dueAge";
import { STATUS_INFO, STATUS_ORDER, istDateKey, type FollowUpStatus } from "@/lib/followUp";
import { ColourBars, ColourTiles, emptyParts, rupees, toBarRows, type BarRow } from "@/components/followup/ColourBars";
import { DueColourPill } from "@/components/followup/DueBadge";
import { FollowUpStatusPill, followUpDateLine } from "@/components/followup/FollowUpSummary";
import { ExportExcelButton } from "@/components/ui/ExportExcelButton";
import { SendStatementButton } from "@/components/team/SendStatementButton";

const PAGE_SIZE = 25;
const select = "min-h-11 w-full rounded-lg border-2 border-slate-300 bg-white px-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none";
const panel = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";

const ageOf = (b: PartyBill, todayMs: number) =>
  b.invoiceDate ? Math.max(0, Math.round((todayMs - Date.parse(`${b.invoiceDate.slice(0, 10)}T00:00:00Z`)) / 86_400_000)) : null;

const bucketOf = (age: number) => (age <= 30 ? 0 : age <= 60 ? 1 : age <= 90 ? 2 : 3);

/** The same party counting only one series' bills. Its colour stays the party's own. */
function onlySeries(p: DueParty, series: string, todayMs: number): DueParty {
  const bills = (p.bills ?? []).filter((b) => (billSeries(b.invoiceNo) ?? NO_SERIES) === series);
  const buckets = [0, 0, 0, 0];
  let over60 = 0;
  for (const b of bills) {
    const age = ageOf(b, todayMs);
    if (b.outstandingAmount <= 0 || age == null) continue;
    buckets[bucketOf(age)] += b.outstandingAmount;
    if (age > 60) over60 += b.outstandingAmount;
  }
  return { ...p, bills, buckets, over60, billCount: bills.length, outstanding: p.series[series] ?? 0, series: { [series]: p.series[series] ?? 0 } };
}

function Tile({ label, value, hint, tone = "text-slate-900" }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <div className={panel}>
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className={`mt-1 break-words text-lg font-extrabold tabular-nums sm:text-2xl ${tone}`}>{value}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );
}

export function CollectionsDashboard({ parties, colourLabels }: { parties: DueParty[]; colourLabels: Record<DueColour, string> }) {
  const [query, setQuery] = useState("");
  const [route, setRoute] = useState("");
  const [series, setSeries] = useState("");
  const [colour, setColour] = useState<DueColour | "">("");
  const [bucket, setBucket] = useState<number | null>(null);
  const [status, setStatus] = useState<FollowUpStatus | null>(null);
  const [over60Only, setOver60Only] = useState(false);
  const [sort, setSort] = useState<"outstanding" | "over60">("outstanding");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [open, setOpen] = useState<string | null>(null);
  const [allRoutes, setAllRoutes] = useState(false);

  const todayMs = Date.parse(`${istDateKey()}T00:00:00Z`);
  const routeNames = [...new Set(parties.map((p) => p.routeName ?? "No route"))].sort((a, b) => a.localeCompare(b));
  const seriesNames = [...new Set(parties.flatMap((p) => Object.keys(p.series)))].sort((a, b) => a.localeCompare(b));

  const term = query.trim().toLowerCase();
  const matchesText = (p: DueParty) => !term || [p.name, p.code ?? "", p.routeName ?? ""].some((v) => v.toLowerCase().includes(term));
  const inRoute = (p: DueParty) => !route || (p.routeName ?? "No route") === route;
  const searched = parties.filter((p) => matchesText(p) && inRoute(p));
  const inSeries = series ? searched.filter((p) => series in p.series).map((p) => onlySeries(p, series, todayMs)) : searched;
  const base = inSeries.filter((p) => !over60Only || p.over60 > 0);
  const filtered = base.filter(
    (p) => (!colour || p.colour === colour) && (bucket == null || p.buckets[bucket] > 0) && (!status || p.follow.status === status),
  );
  const table = [...filtered].sort((a, b) => b[sort] - a[sort]);

  const sum = (list: DueParty[], of: (p: DueParty) => number) => list.reduce((s, p) => s + of(p), 0);
  const withStatus = (s: FollowUpStatus) => filtered.filter((p) => p.follow.status === s);
  const credits = sum(filtered, (p) => (p.bills ?? []).reduce((s, b) => s + Math.min(0, b.outstandingAmount), 0));

  const ageRows = AGE_BUCKETS.map((label, i) => ({
    label,
    amount: sum(base.filter((p) => !colour || p.colour === colour), (p) => p.buckets[i]),
    count: base.filter((p) => (!colour || p.colour === colour) && p.buckets[i] > 0).length,
  }));
  const ageMax = Math.max(1, ...ageRows.map((r) => r.amount));

  const coloured = base.filter((p) => !colour || p.colour === colour);
  const statusRows = toBarRows(coloured, STATUS_ORDER.map((s) => ({ key: s, label: STATUS_INFO[s].label })), (p) => p.follow.status);

  // Series and route charts ignore their own filter, so another can still be picked.
  const seriesSource = searched.filter((p) => (!colour || p.colour === colour) && (!over60Only || p.over60 > 0));
  const seriesMap = new Map<string, BarRow>();
  for (const p of seriesSource) {
    for (const [key, amount] of Object.entries(p.series)) {
      const row = seriesMap.get(key) ?? { key, label: key, count: 0, total: 0, parts: emptyParts() };
      row.count += 1;
      row.total += amount;
      row.parts[p.colour] += Math.max(0, amount);
      seriesMap.set(key, row);
    }
  }
  const seriesRows = [...seriesMap.values()].sort((a, b) => b.total - a.total);

  const routeSource = (series ? parties.filter((p) => series in p.series).map((p) => onlySeries(p, series, todayMs)) : parties).filter(
    (p) => matchesText(p) && (!colour || p.colour === colour) && (!over60Only || p.over60 > 0),
  );
  const routeKeys = [...new Set(routeSource.map((p) => p.routeName ?? "No route"))].map((r) => ({ key: r, label: r }));
  const routeRows = toBarRows(routeSource, routeKeys, (p) => p.routeName ?? "No route").sort((a, b) => b.total - a.total);

  const reset = () => { setShown(PAGE_SIZE); setOpen(null); };
  const anyFilter = query || route || series || colour || bucket != null || status || over60Only;

  return (
    <div className="space-y-4">
      <section className={`${panel} space-y-3`} aria-label="Filters">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input type="search" className={select} placeholder="Search shop, code or route" aria-label="Search shop, code or route" value={query} onChange={(e) => { setQuery(e.target.value); reset(); }} />
          <select className={select} aria-label="Route" value={route} onChange={(e) => { setRoute(e.target.value); reset(); }}>
            <option value="">All routes</option>
            {routeNames.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select className={select} aria-label="Bill series" value={series} onChange={(e) => { setSeries(e.target.value); reset(); }}>
            <option value="">All bill series</option>
            {seriesNames.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-h-9 items-center gap-2 text-sm font-medium text-slate-700">
            <input type="checkbox" checked={over60Only} onChange={(e) => { setOver60Only(e.target.checked); reset(); }} /> Only shops with bills over 60 days
          </label>
          {anyFilter && (
            <button type="button" className="text-sm font-semibold text-blue-700 hover:underline" onClick={() => { setQuery(""); setRoute(""); setSeries(""); setColour(""); setBucket(null); setStatus(null); setOver60Only(false); reset(); }}>
              Clear all filters
            </button>
          )}
        </div>
        <ColourTiles parties={inSeries.filter((p) => !over60Only || p.over60 > 0)} colourLabels={colourLabels} selected={colour} onSelect={(c) => { setColour(c); reset(); }} />
        <p className="text-xs text-slate-500">A shop&rsquo;s colour comes from its oldest unpaid bill in any series.</p>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Outstanding (after credits)" value={rupees(sum(filtered, (p) => p.outstanding))} hint={`${filtered.length} parties${credits < 0 ? ` · credits ${rupees(credits)}` : ""}`} />
        <Tile label="Unpaid bills over 60 days" value={rupees(sum(filtered, (p) => p.over60))} hint={`${filtered.filter((p) => p.over60 > 0).length} parties · before credits`} tone="text-red-700" />
        <Tile label="Not contacted in 30 days" value={rupees(sum(withStatus("NOT_CONTACTED"), (p) => p.outstanding))} hint={`${withStatus("NOT_CONTACTED").length} parties, from updates saved here`} />
        <Tile label="Promise date passed" value={rupees(sum(withStatus("BROKEN"), (p) => p.outstanding))} hint={`${withStatus("BROKEN").length} passed · ${withStatus("DUE_TODAY").length} due · ${withStatus("WAITING").length} waiting`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel}>
          <h2 className="text-base font-bold text-slate-900">Age of unpaid bills</h2>
          <p className="mb-2 text-xs text-slate-500">From the bill date, before credits. Tap to list those shops.</p>
          <ul className="space-y-1">
            {ageRows.map((r, i) => (
              <li key={r.label}>
                <button type="button" aria-pressed={bucket === i} onClick={() => { setBucket(bucket === i ? null : i); reset(); }} className={`block w-full rounded-lg px-2 py-1.5 text-left ${bucket === i ? "bg-blue-50 ring-2 ring-blue-600" : "hover:bg-slate-50"}`}>
                  <span className="flex flex-wrap justify-between gap-x-2 text-sm">
                    <span className="font-semibold text-slate-900">{r.label}</span>
                    <span className="text-xs tabular-nums text-slate-600">{r.count} parties · {rupees(r.amount)}</span>
                  </span>
                  <span className="mt-1 block h-3 rounded-r bg-blue-600" style={{ width: `${(r.amount / ageMax) * 100}%` }} />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className={panel}>
          <h2 className="text-base font-bold text-slate-900">Follow-up status</h2>
          <p className="mb-2 text-xs text-slate-500">
            Split by shop colour. <Link href="/team/followups" className="font-semibold text-blue-700 hover:underline">Open the follow-up chart</Link>
          </p>
          <ColourBars rows={statusRows} colourLabels={colourLabels} selected={status} onSelect={(k) => { setStatus(k as FollowUpStatus | null); reset(); }} />
        </section>

        <section className={panel}>
          <h2 className="text-base font-bold text-slate-900">By bill series</h2>
          <p className="mb-2 text-xs text-slate-500">A party can appear in more than one series.</p>
          <ColourBars rows={seriesRows} colourLabels={colourLabels} selected={series || null} onSelect={(k) => { setSeries(k ?? ""); reset(); }} />
        </section>

        <section className={panel}>
          <h2 className="text-base font-bold text-slate-900">By route</h2>
          <p className="mb-2 text-xs text-slate-500">{allRoutes ? "All routes" : "Ten largest"}, by each shop&rsquo;s main route.</p>
          <ColourBars rows={allRoutes ? routeRows : routeRows.slice(0, 10)} colourLabels={colourLabels} selected={route || null} onSelect={(k) => { setRoute(k ?? ""); reset(); }} />
          {routeRows.length > 10 && (
            <button type="button" onClick={() => setAllRoutes(!allRoutes)} className="mt-2 text-sm font-semibold text-blue-700 hover:underline">
              {allRoutes ? "Show ten largest" : `Show all ${routeRows.length} routes`}
            </button>
          )}
        </section>
      </div>

      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Parties ({table.length})</h2>
          <div className="flex flex-wrap items-center gap-2">
            <select className={`${select} w-auto`} aria-label="Sort parties" value={sort} onChange={(e) => setSort(e.target.value as "outstanding" | "over60")}>
              <option value="outstanding">Largest outstanding</option>
              <option value="over60">Largest over 60 days</option>
            </select>
            <ExportExcelButton
              filename="outstanding-parties"
              data={table.map((p) => ({
                Code: p.code ?? "",
                Shop: p.name,
                Route: p.routeName ?? "",
                Colour: colourLabels[p.colour],
                [series ? `Outstanding (${series})` : "Outstanding"]: Math.round(p.outstanding),
                "Over 60 days": Math.round(p.over60),
                "Oldest bill (days)": p.oldestDays ?? "",
                "Follow-up": STATUS_INFO[p.follow.status].label,
                "Date detail": followUpDateLine(p.follow),
              }))}
            />
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm sm:min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Party</th>
                <th className="hidden py-2 pr-3 sm:table-cell">Colour</th>
                <th className="py-2 text-right sm:pr-3">Outstanding</th>
                <th className="hidden py-2 pr-3 text-right sm:table-cell">Over 60 days</th>
                <th className="hidden py-2 pr-3 sm:table-cell">Follow-up</th>
              </tr>
            </thead>
            <tbody>
              {table.slice(0, shown).map((p) => {
                const expanded = open === p.storeId;
                return (
                  <Fragment key={p.storeId}>
                    <tr className="border-b border-slate-100 align-top">
                      <td className="py-2 pr-3">
                        <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : p.storeId)} className="text-left font-semibold text-blue-800 hover:underline">
                          {expanded ? "▾" : "▸"} {p.code ? `${p.code} - ` : ""}{p.name}
                        </button>
                        <span className="block text-xs text-slate-500">
                          {p.routeName ?? "No route"}{p.figuresFrom ? " · older figures" : ""}
                        </span>
                        <span className="mt-1 flex flex-wrap gap-1 sm:hidden">
                          <DueColourPill colour={p.colour} label={colourLabels[p.colour]} />
                          <FollowUpStatusPill state={p.follow} />
                        </span>
                      </td>
                      <td className="hidden py-2 pr-3 sm:table-cell"><DueColourPill colour={p.colour} label={colourLabels[p.colour]} /></td>
                      <td className="py-2 text-right font-semibold tabular-nums text-slate-900 sm:pr-3">{rupees(p.outstanding)}</td>
                      <td className="hidden py-2 pr-3 text-right tabular-nums text-slate-700 sm:table-cell">{p.over60 > 0 ? rupees(p.over60) : "—"}</td>
                      <td className="hidden py-2 pr-3 sm:table-cell">
                        <FollowUpStatusPill state={p.follow} />
                        <span className="mt-1 block text-xs text-slate-500">{followUpDateLine(p.follow)}</span>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="border-b border-slate-200 bg-slate-50">
                        <td colSpan={5} className="p-3">
                          <table className="w-full max-w-xl text-left text-xs">
                            <thead>
                              <tr className="text-slate-500">
                                <th className="py-1 pr-3">Bill</th>
                                <th className="py-1 pr-3">Date</th>
                                <th className="py-1 pr-3 text-right">Age (days)</th>
                                <th className="py-1 text-right">Outstanding</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(p.bills ?? []).map((b, i) => (
                                <tr key={`${b.invoiceNo}-${i}`} className="border-t border-slate-200">
                                  <td className="py-1 pr-3 font-medium text-slate-900">{b.invoiceNo ?? "—"}</td>
                                  <td className="py-1 pr-3 text-slate-600">{b.invoiceDate ? new Date(b.invoiceDate).toLocaleDateString("en-IN", { timeZone: "UTC" }) : "—"}</td>
                                  <td className="py-1 pr-3 text-right tabular-nums text-slate-600">{ageOf(b, todayMs) ?? "—"}</td>
                                  <td className="py-1 text-right tabular-nums text-slate-900">{rupees(b.outstandingAmount)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <div className="mt-3 flex max-w-xl flex-wrap items-start gap-2">
                            <div className="min-w-56 flex-1">
                              <SendStatementButton
                                phone={p.phone}
                                label={series ? `Send ${series} bills on WhatsApp` : "Send Outstanding on WhatsApp"}
                                entries={(p.bills ?? []).map((b) => ({ ...b, invoiceDate: b.invoiceDate ? new Date(b.invoiceDate) : null }))}
                              />
                            </div>
                            <Link href={`/team/outstanding/party/${p.storeId}`} className="min-h-11 flex-1 rounded-lg border-2 border-blue-700 px-4 py-2 text-center text-sm font-semibold text-blue-700 hover:bg-white">
                              History and add update
                            </Link>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {table.length === 0 && <p className="py-6 text-center text-slate-500">No parties match these filters.</p>}
        {table.length > shown && (
          <button type="button" onClick={() => setShown(shown + PAGE_SIZE)} className="mt-3 min-h-11 w-full rounded-lg border-2 border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Show more ({table.length - shown} left)
          </button>
        )}
      </section>
    </div>
  );
}
