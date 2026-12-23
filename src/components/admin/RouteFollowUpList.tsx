"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { saveCounterFollowUp } from "@/actions/followUpActions";
import { EMPTY_RESULT, type CounterResult } from "@/lib/followUp";
import { clsx } from "@/lib/clsx";

export interface FollowUpParty {
  storeId: string;
  label: string;
  outstanding: number;
  bills: number;
  oldestDays: number | null;
  saved: CounterResult;
}

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const same = (a: CounterResult, b: CounterResult) => a.payment === b.payment && a.order === b.order && a.notMet === b.notMet;
const answered = (r: CounterResult) => r.notMet || r.payment !== null || r.order !== null;

export function RouteFollowUpList({ parties }: { parties: FollowUpParty[] }) {
  const [saved, setSaved] = useState<Record<string, CounterResult>>(() => Object.fromEntries(parties.map((p) => [p.storeId, p.saved])));
  const all = parties.map((p) => saved[p.storeId] ?? EMPTY_RESULT);
  const count = (test: (r: CounterResult) => boolean) => all.filter(test).length;
  const totals = [
    ["Done", `${count(answered)}/${parties.length}`],
    ["Payment clear", count((r) => r.payment === "PAYMENT_RECEIVED")],
    ["Pay online", count((r) => r.payment === "PAY_ONLINE")],
    ["Yes order", count((r) => r.order === "ORDER_YES")],
    ["No order", count((r) => r.order === "ORDER_NO")],
    ["Did not meet", count((r) => r.notMet)],
  ] as const;

  if (parties.length === 0) return <p className="py-6 text-center text-slate-400">No outstanding on this route.</p>;

  return (
    <>
      <dl className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {totals.map(([name, value]) => (
          <div key={name} className="rounded-lg bg-white p-2 text-center shadow-sm">
            <dt className="text-[11px] leading-tight text-slate-500">{name}</dt>
            <dd className="text-lg font-bold tabular-nums text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="space-y-2">
        {parties.map((p, i) => (
          <PartyRow
            key={p.storeId}
            party={p}
            number={i + 1}
            saved={saved[p.storeId] ?? EMPTY_RESULT}
            onSaved={(r) => setSaved((s) => ({ ...s, [p.storeId]: r }))}
          />
        ))}
      </ul>
    </>
  );
}

function PartyRow({ party: p, number, saved, onSaved }: { party: FollowUpParty; number: number; saved: CounterResult; onSaved: (r: CounterResult) => void }) {
  const [pick, setPick] = useState<CounterResult>(saved);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const changed = !same(pick, saved);

  // One from payment and one from order. "Did not meet" replaces both.
  function tap(next: Partial<CounterResult>) {
    setError(null);
    setPick((cur) => ({ ...cur, notMet: false, ...next }));
  }

  function save() {
    start(async () => {
      try {
        const res = await saveCounterFollowUp({ storeId: p.storeId, ...pick });
        if (res.ok) onSaved(pick);
        else setError(res.error ?? "Could not save.");
      } catch {
        setError("Could not save. Check the internet and try again.");
      }
    });
  }

  const button = (label: string, on: boolean, colour: string, onClick: () => void) => (
    <button
      type="button"
      aria-pressed={on}
      disabled={pending}
      onClick={onClick}
      className={clsx("min-h-11 rounded-lg border-2 px-2 text-sm font-semibold disabled:opacity-60", on ? colour : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")}
    >
      {label}
    </button>
  );

  return (
    <li className="rounded-xl bg-white p-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800">{number}</span>
        <div className="min-w-0 flex-1">
          <Link href={`/team/outstanding/party/${p.storeId}`} className="font-semibold text-blue-800 underline decoration-blue-200 underline-offset-2">
            {p.label}
          </Link>
          <p className="text-xs text-slate-500">
            {p.bills} {p.bills === 1 ? "bill" : "bills"}
            {p.oldestDays != null ? ` · oldest ${p.oldestDays} days` : ""}
          </p>
        </div>
        <span className="shrink-0 font-bold tabular-nums text-red-700">{rupees(p.outstanding)}</span>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
        {button("Payment clear", pick.payment === "PAYMENT_RECEIVED", "border-green-700 bg-green-700 text-white", () =>
          tap({ payment: pick.payment === "PAYMENT_RECEIVED" ? null : "PAYMENT_RECEIVED" }),
        )}
        {button("Will send payment online", pick.payment === "PAY_ONLINE", "border-blue-700 bg-blue-700 text-white", () =>
          tap({ payment: pick.payment === "PAY_ONLINE" ? null : "PAY_ONLINE" }),
        )}
        {button("Yes order", pick.order === "ORDER_YES", "border-violet-700 bg-violet-700 text-white", () =>
          tap({ order: pick.order === "ORDER_YES" ? null : "ORDER_YES" }),
        )}
        {button("No order", pick.order === "ORDER_NO", "border-slate-700 bg-slate-700 text-white", () =>
          tap({ order: pick.order === "ORDER_NO" ? null : "ORDER_NO" }),
        )}
        <div className="col-span-2 grid">
          {button("Did not meet", pick.notMet, "border-orange-600 bg-orange-600 text-white", () => {
            setError(null);
            setPick({ payment: null, order: null, notMet: !pick.notMet });
          })}
        </div>
      </div>

      {changed && answered(pick) && (
        <button type="button" onClick={save} disabled={pending} className="mt-2 min-h-11 w-full rounded-lg bg-blue-600 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
          {pending ? "Saving..." : "Save"}
        </button>
      )}
      {!changed && answered(saved) && <p className="mt-2 text-center text-xs font-semibold text-green-700">✓ Saved</p>}
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </li>
  );
}
