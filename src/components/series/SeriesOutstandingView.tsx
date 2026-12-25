"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SeriesParty } from "@/lib/seriesOutstanding";
import { SendStatementButton } from "@/components/team/SendStatementButton";

const rupees = (n: number) => `${n < 0 ? "−" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function SeriesOutstandingView({ parties, series, now }: { parties: SeriesParty[]; series: string[]; now: number }) {
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState<string | null>(null);
  // Every party starts open; tapping its name folds it away.
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());

  const term = query.trim().toLowerCase();
  const rows = parties
    .map((p) => {
      const bills = only ? p.bills.filter((b) => b.series === only) : p.bills;
      // Age of the party's oldest unpaid bill; credits don't age.
      const ages = bills
        .filter((b) => b.outstanding > 0 && b.invoiceDate)
        .map((b) => Math.max(0, Math.floor((now - Date.parse(b.invoiceDate as string)) / 86_400_000)));
      const oldest = ages.length ? Math.max(...ages) : null;
      return { ...p, bills, oldest, total: bills.reduce((sum, b) => sum + b.outstanding, 0) };
    })
    .filter((p) => p.bills.length > 0)
    .filter(
      (p) =>
        !term ||
        [p.name, p.code ?? "", p.route ?? "", ...p.bills.map((b) => b.invoiceNo)].some((v) => v.toLowerCase().includes(term)),
    )
    .sort((a, b) => b.total - a.total);

  const total = rows.reduce((sum, p) => sum + p.total, 0);
  const billCount = rows.reduce((sum, p) => sum + p.bills.length, 0);

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm font-semibold text-slate-500">{term ? "Total of search results" : "Total outstanding"}</p>
        <p className="text-3xl font-extrabold tabular-nums text-red-700">{rupees(total)}</p>
        <p className="text-xs text-slate-500">
          {rows.length} {rows.length === 1 ? "party" : "parties"} · {billCount} {billCount === 1 ? "bill" : "bills"}
        </p>
        {series.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Series">
            {[null, ...series].map((s) => (
              <button
                key={s ?? "all"}
                type="button"
                onClick={() => setOnly(s)}
                aria-pressed={only === s}
                className={
                  only === s
                    ? "min-h-10 rounded-full bg-blue-700 px-4 text-sm font-semibold text-white"
                    : "min-h-10 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-700"
                }
              >
                {s ?? "All"}
              </button>
            ))}
          </div>
        )}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search party, route or bill number"
          aria-label="Search party, route or bill number"
          className="mt-3 h-12 w-full rounded-xl border-2 border-slate-300 px-3 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
        />
      </div>

      <ul className="space-y-2">
        {rows.map((p) => {
          const expanded = !closed.has(p.storeId);
          return (
            <li key={p.storeId} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() =>
                  setClosed((was) => {
                    const next = new Set(was);
                    if (!next.delete(p.storeId)) next.add(p.storeId);
                    return next;
                  })
                }
                aria-expanded={expanded}
                className="flex w-full items-start justify-between gap-3 p-4 text-left"
              >
                <span className="min-w-0">
                  <span className="block font-semibold text-slate-900">
                    {p.name}
                    {p.code ? ` (${p.code})` : ""}
                    {p.oldest != null && (
                      <span className="whitespace-nowrap text-red-700">
                        {" "}
                        · {p.oldest} {p.oldest === 1 ? "day" : "days"} old
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {p.route ?? "No route"} · {p.bills.length} {p.bills.length === 1 ? "bill" : "bills"}
                  </span>
                </span>
                <span className="shrink-0 text-lg font-bold tabular-nums text-red-700">{rupees(p.total)}</span>
              </button>
              {expanded && (
                <div className="border-t border-slate-100 px-4 pt-3">
                  <SendStatementButton
                    phone={p.phone}
                    scope={[...new Set(p.bills.map((b) => b.series))].join(", ")}
                    entries={p.bills.map((b) => ({
                      invoiceNo: b.invoiceNo,
                      invoiceDate: b.invoiceDate ? new Date(b.invoiceDate) : null,
                      amount: b.amount,
                      outstandingAmount: b.outstanding,
                    }))}
                  />
                </div>
              )}
              {expanded && (
                <ul className="divide-y divide-slate-100 px-4">
                  {p.bills.map((b) => {
                    const overdue = b.outstanding > 0 && b.dueDate != null && Date.parse(b.dueDate) < now;
                    return (
                      <li key={b.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                        <span className="min-w-0">
                          <span className="block font-medium text-slate-900">{b.invoiceNo}</span>
                          <span className="block text-xs text-slate-500">
                            {b.invoiceDate
                              ? `${day(b.invoiceDate)} · ${Math.max(0, Math.floor((now - Date.parse(b.invoiceDate)) / 86_400_000))} days old`
                              : "No bill date"}
                          </span>
                          {b.dueDate && (
                            <span className={`block text-xs ${overdue ? "font-semibold text-red-700" : "text-slate-500"}`}>
                              Due {day(b.dueDate)}
                              {overdue ? " · overdue" : ""}
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-right tabular-nums">
                          <span className="block font-semibold text-slate-900">{rupees(b.outstanding)}</span>
                          {b.outstanding !== b.amount && <span className="block text-xs text-slate-500">of {rupees(b.amount)}</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length === 0 && <p className="py-8 text-center text-slate-500">No outstanding bills found.</p>}
    </div>
  );
}

export function SeriesSignOut() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch("/api/series/logout", { method: "POST" });
        router.push("/series/login");
        router.refresh();
      }}
      className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700"
    >
      Sign out
    </button>
  );
}
