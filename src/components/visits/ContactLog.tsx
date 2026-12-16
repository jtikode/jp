"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { ExportExcelButton } from "@/components/ui/ExportExcelButton";
import { ResultPill, formatContactTime, orderText } from "@/components/visits/ContactSummary";
import { CONTACT_RESULTS, NO_ORDER_LABELS, VISIT_RESULT_LABELS } from "@/lib/contactResults";
import { storeLabel } from "@/lib/storeLabel";
import type { Contact } from "@/lib/contactHistory";

const PAGE = 100;
const SELECT = "min-h-11 w-44 rounded-lg border border-slate-300 bg-white px-3 text-sm";

/** Every visit and call in the period, filtered by who, result and reason. */
export function ContactLog({ contacts, showPeople }: { contacts: Contact[]; showPeople: boolean }) {
  const [person, setPerson] = useState("");
  const [kind, setKind] = useState("");
  const [result, setResult] = useState("");
  const [reason, setReason] = useState("");
  const [route, setRoute] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const people = useMemo(() => [...new Set(contacts.map((c) => c.by))].sort(), [contacts]);
  const routes = useMemo(() => [...new Set(contacts.map((c) => c.route))].sort(), [contacts]);

  const base = contacts.filter(
    (c) => (!person || c.by === person) && (!kind || c.kind === kind) && (!route || c.route === route),
  );
  const shown = base.filter(
    (c) =>
      (!result || (result === "NONE" ? c.result === null : c.result === result)) &&
      (!reason || (reason === "ORDER" ? c.hasOrder : c.noOrderReason === reason)),
  );

  const summary = people
    .map((name) => {
      const own = base.filter((c) => c.by === name);
      return {
        name,
        total: own.length,
        counts: CONTACT_RESULTS.map((r) => own.filter((c) => c.result === r).length),
        blank: own.filter((c) => c.result === null).length,
        orders: own.filter((c) => c.hasOrder).length,
      };
    })
    .filter((s) => s.total > 0);

  const pick = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    set(e.target.value);
    setLimit(PAGE);
  };

  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap gap-3">
        {showPeople && (
          <select value={person} onChange={pick(setPerson)} aria-label="Person" className={SELECT}>
            <option value="">Everyone</option>
            {people.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        )}
        <select value={kind} onChange={pick(setKind)} aria-label="Visits or calls" className={SELECT}>
          <option value="">Visits and calls</option>
          <option value="visit">Visits only</option>
          <option value="call">Calls only</option>
        </select>
        <select value={result} onChange={pick(setResult)} aria-label="Whom they met" className={SELECT}>
          <option value="">Any result</option>
          {CONTACT_RESULTS.map((r) => (
            <option key={r} value={r}>
              {VISIT_RESULT_LABELS[r]}
            </option>
          ))}
          <option value="NONE">Not recorded</option>
        </select>
        <select value={reason} onChange={pick(setReason)} aria-label="Order or reason" className={SELECT}>
          <option value="">Order or no order</option>
          <option value="ORDER">Order taken</option>
          {Object.entries(NO_ORDER_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              No order: {label}
            </option>
          ))}
        </select>
        <select value={route} onChange={pick(setRoute)} aria-label="Route" className={SELECT}>
          <option value="">All routes</option>
          {routes.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </Card>

      {showPeople && summary.length > 0 && (
        <Card className="overflow-x-auto">
          <h2 className="mb-2 text-base font-bold text-slate-900">By person</h2>
          <table className="w-full min-w-[34rem] text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Total</th>
                {CONTACT_RESULTS.map((r) => (
                  <th key={r} className="py-2 pr-3">
                    {VISIT_RESULT_LABELS[r]}
                  </th>
                ))}
                <th className="py-2 pr-3">Not recorded</th>
                <th className="py-2">Orders</th>
              </tr>
            </thead>
            <tbody>
              {summary.map((s) => (
                <tr key={s.name} className="border-b border-slate-100">
                  <td className="py-2 pr-3 font-medium text-slate-900">{s.name}</td>
                  <td className="py-2 pr-3">{s.total}</td>
                  {s.counts.map((n, i) => (
                    <td key={i} className="py-2 pr-3">
                      {n}
                    </td>
                  ))}
                  <td className="py-2 pr-3">{s.blank}</td>
                  <td className="py-2">{s.orders}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          <span className="font-bold text-slate-900">{shown.length}</span> {shown.length === 1 ? "entry" : "entries"}
        </p>
        <ExportExcelButton
          data={shown.map((c) => ({
            When: formatContactTime(c.at),
            Type: c.kind === "visit" ? "Visit" : "Call",
            By: c.by,
            Code: c.storeCode ?? "",
            Medical: c.storeName,
            Route: c.route,
            Result: c.result ? VISIT_RESULT_LABELS[c.result] : "",
            Order: orderText(c),
            Collection: c.collection ?? "",
            Notes: c.notes.join("; "),
          }))}
          filename="visit-call-history"
        />
      </div>

      {shown.slice(0, limit).map((c) => (
        <Link key={c.id} href={`/team/visits/${c.storeId}`} className="block">
          <Card className="hover:bg-slate-50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900">{storeLabel(c.storeName, c.storeCode)}</p>
              <ResultPill kind={c.kind} result={c.result} />
            </div>
            <p className="text-xs text-slate-500">
              {c.kind === "visit" ? "Visit" : "Call"} by {c.by} · {formatContactTime(c.at)} · {c.route}
            </p>
            <p className="text-sm text-slate-700">
              {orderText(c)}
              {c.collection ? ` · Collected ₹${c.collection.toLocaleString("en-IN")}` : ""}
              {c.notes.length > 0 ? ` · ${c.notes.join("; ")}` : ""}
            </p>
          </Card>
        </Link>
      ))}
      {shown.length === 0 && <p className="py-6 text-center text-slate-500">Nothing matches these filters in this period.</p>}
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
