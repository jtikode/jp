"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { ExportExcelButton } from "@/components/ui/ExportExcelButton";
import { DueColourPill } from "@/components/followup/DueBadge";
import { ResultPill, formatContactTime, orderText } from "@/components/visits/ContactSummary";
import { VISIT_RESULT_LABELS } from "@/lib/contactResults";
import { TAG_GROUPS, matchesTags } from "@/lib/partyTags";
import { storeLabel } from "@/lib/storeLabel";
import type { TaggedParty } from "@/lib/contactHistory";
import type { DueColour } from "@/lib/dueAge";

const PAGE = 100;

export function PartyTagList({ parties, colourLabels }: { parties: TaggedParty[]; colourLabels: Record<DueColour, string> }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [route, setRoute] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const routes = useMemo(() => [...new Set(parties.map((p) => p.route))].sort((a, b) => a.localeCompare(b)), [parties]);
  const inScope = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parties.filter(
      (p) => (!route || p.route === route) && (!q || `${p.name} ${p.code ?? ""} ${p.address}`.toLowerCase().includes(q)),
    );
  }, [parties, route, query]);
  const shown = useMemo(() => inScope.filter((p) => matchesTags(p.tags, selected)), [inScope, selected]);
  const counts = useMemo(() => {
    const out = new Map<string, number>();
    for (const p of inScope) for (const tag of p.tags) out.set(tag, (out.get(tag) ?? 0) + 1);
    return out;
  }, [inScope]);

  function toggle(key: string) {
    setLimit(PAGE);
    setSelected((s) => (s.includes(key) ? s.filter((k) => k !== key) : [...s, key]));
  }

  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <div className="flex flex-wrap gap-3">
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="Search name, code or area"
            aria-label="Search medicals"
            autoComplete="off"
            className="min-h-11 min-w-[12rem] flex-1 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <select
            value={route}
            onChange={(e) => {
              setRoute(e.target.value);
              setLimit(PAGE);
            }}
            aria-label="Route"
            className="min-h-11 w-48 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">All routes</option>
            {routes.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        {TAG_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-1 text-xs font-semibold text-slate-500">{group.label}</p>
            <div className="flex flex-wrap gap-2">
              {group.tags.map((tag) => {
                const on = selected.includes(tag.key);
                return (
                  <button
                    key={tag.key}
                    type="button"
                    onClick={() => toggle(tag.key)}
                    aria-pressed={on}
                    className={`min-h-9 rounded-full border px-3 py-1 text-xs font-semibold ${
                      on ? "border-blue-700 bg-blue-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {tag.label} ({counts.get(tag.key) ?? 0})
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          <span className="font-bold text-slate-900">{shown.length}</span> of {parties.length} medicals
        </p>
        <div className="flex items-center gap-3">
          {selected.length > 0 && (
            <button type="button" onClick={() => setSelected([])} className="text-sm font-semibold text-blue-700 hover:underline">
              Clear tags
            </button>
          )}
          <ExportExcelButton
            data={shown.map((p) => ({
              Code: p.code ?? "",
              Name: p.name,
              Route: p.route,
              Address: p.address,
              Outstanding: Math.round(p.outstanding),
              "Last contact": p.last ? formatContactTime(p.last.at) : "",
              By: p.last?.by ?? "",
              Result: p.last?.result ? VISIT_RESULT_LABELS[p.last.result] : "",
              Order: p.last ? orderText(p.last) : "",
              Notes: p.last?.notes.join("; ") ?? "",
            }))}
            filename="medicals-by-tag"
          />
        </div>
      </div>

      {shown.slice(0, limit).map((p) => (
        <Link key={p.storeId} href={`/team/visits/${p.storeId}`} className="block">
          <Card className="hover:bg-slate-50">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{storeLabel(p.name, p.code)}</p>
                <p className="text-xs text-slate-500">
                  {p.route} · {p.address}
                </p>
              </div>
              {p.outstanding > 0 && (
                <span className="shrink-0 text-sm font-bold text-red-700">₹{Math.round(p.outstanding).toLocaleString("en-IN")}</span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {p.last ? <ResultPill kind={p.last.kind} result={p.last.result} /> : <span className="text-xs text-slate-500">No visit or call in 6 months</span>}
              {p.outstanding > 0 && <DueColourPill colour={p.colour} label={colourLabels[p.colour]} />}
              {p.tags.includes("owner-missed") && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Owner missed 2+</span>
              )}
            </div>
            {p.last && (
              <p className="mt-1 text-xs text-slate-600">
                {p.last.kind === "visit" ? "Visit" : "Call"} by {p.last.by}, {formatContactTime(p.last.at)} · {orderText(p.last)}
                {p.last.notes.length > 0 ? ` · ${p.last.notes.join("; ")}` : ""}
              </p>
            )}
          </Card>
        </Link>
      ))}
      {shown.length === 0 && <p className="py-6 text-center text-slate-500">No medical matches. Remove a tag or clear the search.</p>}
      {shown.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((n) => n + PAGE)}
          className="min-h-11 w-full rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Show more ({shown.length - limit} left)
        </button>
      )}
    </div>
  );
}
