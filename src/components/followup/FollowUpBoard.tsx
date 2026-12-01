"use client";

import { useState } from "react";
import Link from "next/link";
import type { DueParty } from "@/lib/collections";
import type { DueColour } from "@/lib/dueAge";
import { FOLLOW_UP_STEPS, STATUS_INFO, STATUS_ORDER, formatStamp, outcomeLabel, stepLabel, type FollowUpStatus } from "@/lib/followUp";
import { ColourBars, ColourTiles, rupees, toBarRows } from "@/components/followup/ColourBars";
import { DueColourPill } from "@/components/followup/DueBadge";
import { FollowUpStatusPill, FollowUpTracker, followUpDateLine } from "@/components/followup/FollowUpSummary";
import { ExportExcelButton } from "@/components/ui/ExportExcelButton";

const PAGE_SIZE = 30;

const select = "min-h-11 w-full rounded-lg border-2 border-slate-300 bg-white px-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none";

const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" });

export function FollowUpBoard({
  parties,
  colourLabels,
  myUserId,
}: {
  parties: DueParty[];
  colourLabels: Record<DueColour, string>;
  myUserId: string;
}) {
  const hasOwnRoutes = parties.some((p) => p.assigned.some((a) => a.id === myUserId));
  const [mineOnly, setMineOnly] = useState(hasOwnRoutes);
  const [query, setQuery] = useState("");
  const [route, setRoute] = useState("");
  const [colour, setColour] = useState<DueColour | "">("");
  const [step, setStep] = useState("");
  const [person, setPerson] = useState("");
  const [over60Only, setOver60Only] = useState(false);
  const [status, setStatus] = useState<FollowUpStatus | null>(null);
  const [shown, setShown] = useState(PAGE_SIZE);

  const routes = [...new Set(parties.flatMap((p) => p.routeNames))].sort((a, b) => a.localeCompare(b));
  const people = [...new Set(parties.flatMap((p) => [...p.assigned.map((a) => a.name), ...(p.lastBy ? [p.lastBy] : [])]))].sort((a, b) =>
    a.localeCompare(b),
  );

  const term = query.trim().toLowerCase();
  // Everything except the colour and status filters, so their totals stay useful.
  const scoped = parties.filter(
    (p) =>
      (!mineOnly || p.assigned.some((a) => a.id === myUserId)) &&
      (!term || [p.name, p.code ?? "", ...p.routeNames].some((v) => v.toLowerCase().includes(term))) &&
      (!route || p.routeNames.includes(route)) &&
      (!step || (step === "NONE" ? !p.follow.currentStep : p.follow.currentStep === step)) &&
      (!person || p.lastBy === person || p.assigned.some((a) => a.name === person)) &&
      (!over60Only || p.over60 > 0),
  );
  const coloured = scoped.filter((p) => !colour || p.colour === colour);
  const rows = coloured.filter((p) => !status || p.follow.status === status);

  const bars = toBarRows(
    coloured,
    STATUS_ORDER.map((s) => ({ key: s, label: STATUS_INFO[s].label })),
    (p) => p.follow.status,
  );

  const reset = () => setShown(PAGE_SIZE);

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Filters">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <input type="search" className={`${select} col-span-2 lg:col-span-1`} placeholder="Search shop, code or route" aria-label="Search shop, code or route" value={query} onChange={(e) => { setQuery(e.target.value); reset(); }} />
          <select className={select} aria-label="Route" value={route} onChange={(e) => { setRoute(e.target.value); reset(); }}>
            <option value="">All routes</option>
            {routes.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select className={select} aria-label="Last step done" value={step} onChange={(e) => { setStep(e.target.value); reset(); }}>
            <option value="">Any step</option>
            <option value="NONE">No step in 30 days</option>
            {FOLLOW_UP_STEPS.map((s) => <option key={s.key} value={s.key}>Last step: {s.label}</option>)}
          </select>
          <select className={select} aria-label="Person" value={person} onChange={(e) => { setPerson(e.target.value); reset(); }}>
            <option value="">All people</option>
            {people.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-slate-700">
          {hasOwnRoutes && (
            <label className="flex min-h-9 items-center gap-2">
              <input type="checkbox" checked={mineOnly} onChange={(e) => { setMineOnly(e.target.checked); reset(); }} /> My routes only
            </label>
          )}
          <label className="flex min-h-9 items-center gap-2">
            <input type="checkbox" checked={over60Only} onChange={(e) => { setOver60Only(e.target.checked); reset(); }} /> Owner review: bills over 60 days
          </label>
        </div>
        <ColourTiles parties={scoped} colourLabels={colourLabels} selected={colour} onSelect={(c) => { setColour(c); reset(); }} />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Follow-up chart">
        <h2 className="text-base font-bold text-slate-900">Follow-up chart</h2>
        <p className="mb-2 text-xs text-slate-500">Bar length is money outstanding, split by shop colour. Tap a row to list those shops.</p>
        <ColourBars rows={bars} colourLabels={colourLabels} selected={status} onSelect={(k) => { setStatus(k as FollowUpStatus | null); reset(); }} />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">
          {status ? STATUS_INFO[status].label : "All shops"}: {rows.length} · {rupees(rows.reduce((s, p) => s + p.outstanding, 0))}
        </p>
        <ExportExcelButton
          filename="payment-follow-up"
          data={rows.map((p) => ({
            Code: p.code ?? "",
            Shop: p.name,
            Route: p.routeName ?? "",
            Colour: colourLabels[p.colour],
            Outstanding: Math.round(p.outstanding),
            "Over 60 days": Math.round(p.over60),
            Status: STATUS_INFO[p.follow.status].label,
            "Date detail": followUpDateLine(p.follow),
            "Last step": p.follow.currentStep ? stepLabel(p.follow.currentStep) : "",
            "Last update by": p.follow.last?.userName ?? "",
            "Last update": p.follow.last ? `${outcomeLabel(p.follow.last.outcome)}${p.follow.last.note ? `: ${p.follow.last.note}` : ""}` : "",
          }))}
        />
      </div>

      <ul className="grid gap-3 lg:grid-cols-2">
        {rows.slice(0, shown).map((p) => (
          <li key={p.storeId} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/team/outstanding/party/${p.storeId}`} className="font-semibold text-blue-800 underline-offset-2 hover:underline">
                  {p.code ? `${p.code} - ` : ""}{p.name}
                </Link>
                <p className="text-xs text-slate-500">
                  {p.routeName ?? "No route"}
                  {p.oldestDays != null ? ` · oldest bill ${p.oldestDays} days` : ""}
                </p>
              </div>
              <p className="shrink-0 text-lg font-bold tabular-nums text-red-700">{rupees(p.outstanding)}</p>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <DueColourPill colour={p.colour} label={colourLabels[p.colour]} />
              <FollowUpStatusPill state={p.follow} />
              {p.figuresFrom && <span className="rounded-full border border-slate-300 px-2 py-0.5 text-xs text-slate-600">Figures from {shortDay(p.figuresFrom)}</span>}
            </div>
            <p className="mt-2 text-xs font-medium text-slate-700">{followUpDateLine(p.follow)}</p>
            <div className="mt-2"><FollowUpTracker state={p.follow} /></div>
            <p className="mt-2 break-words text-xs text-slate-600">
              {p.follow.last
                ? `Last update: ${p.follow.last.step === "NOTE" ? "Note" : `${stepLabel(p.follow.last.step)}, ${outcomeLabel(p.follow.last.outcome)}`}${p.follow.last.note ? `: ${p.follow.last.note}` : ""} (${p.follow.last.userName}, ${formatStamp(p.follow.last.createdAt)})`
                : "No updates yet."}
            </p>
            <Link href={`/team/outstanding/party/${p.storeId}`} className="mt-3 block min-h-11 rounded-lg border-2 border-blue-700 px-4 py-2 text-center text-sm font-semibold text-blue-700 hover:bg-blue-50">
              Bills, history and add update
            </Link>
          </li>
        ))}
      </ul>
      {rows.length === 0 && <p className="py-8 text-center text-slate-500">No shops match these filters.</p>}
      {rows.length > shown && (
        <button type="button" onClick={() => setShown(shown + PAGE_SIZE)} className="min-h-11 w-full rounded-lg border-2 border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50">
          Show more ({rows.length - shown} left)
        </button>
      )}
    </div>
  );
}
