"use client";

import { useState, useTransition } from "react";
import { changeCalendarNumber, setCalendarGiven } from "@/actions/giftCalendarActions";
import type { CalendarParty } from "@/lib/giftCalendars";

function Party({ party }: { party: CalendarParty }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [number, setNumber] = useState(party.phone);
  const [error, setError] = useState<string | null>(null);

  const run = (action: () => Promise<{ ok: boolean; error?: string }>, done?: () => void) =>
    start(async () => {
      setError(null);
      try {
        const result = await action();
        if (result.ok) done?.();
        else setError(result.error ?? "Could not save.");
      } catch {
        setError("Could not save. Check your internet and try again.");
      }
    });

  return (
    <li className={`rounded-xl border p-3 ${party.given ? "border-green-200 bg-green-50" : "border-slate-200 bg-white"}`}>
      <p className="font-semibold text-slate-900">
        {party.name} <span className="font-normal text-slate-500">· {party.code}</span>
      </p>
      <p className="text-sm text-slate-500">{party.address || "No address"}</p>

      {editing ? (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => changeCalendarNumber(party.id, number), () => setEditing(false));
          }}
        >
          <input
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            inputMode="numeric"
            autoFocus
            aria-label="WhatsApp number"
            placeholder="10 digit number"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-base"
          />
          <button type="submit" disabled={pending} className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white disabled:opacity-60">
            Save
          </button>
          <button type="button" onClick={() => setEditing(false)} className="min-h-11 rounded-lg px-2 text-sm font-semibold text-slate-500">
            Cancel
          </button>
        </form>
      ) : (
        <p className="mt-1 flex items-center gap-3 text-sm">
          {party.phone ? (
            <a href={`https://wa.me/91${party.phone}`} target="_blank" rel="noreferrer" className="font-semibold tabular-nums text-green-700">
              WhatsApp {party.phone}
            </a>
          ) : (
            <span className="font-semibold text-orange-700">No number</span>
          )}
          <button
            type="button"
            onClick={() => {
              setNumber(party.phone);
              setEditing(true);
            }}
            className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            {party.phone ? "Change number" : "Add number"}
          </button>
        </p>
      )}

      {party.given ? (
        <p className="mt-2 flex items-center justify-between text-sm">
          <span className="font-semibold text-green-800">✓ Calendar given {party.given}</span>
          <button type="button" disabled={pending} onClick={() => run(() => setCalendarGiven(party.id, false))} className="min-h-9 px-2 text-xs font-semibold text-slate-500 underline">
            Undo
          </button>
        </p>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => setCalendarGiven(party.id, true))}
          className="mt-2 min-h-12 w-full rounded-lg bg-blue-700 text-sm font-bold text-white disabled:opacity-60"
        >
          {pending ? "Saving..." : "Calendar given"}
        </button>
      )}
      {error && <p className="mt-1 text-sm font-medium text-red-600">{error}</p>}
    </li>
  );
}

/** One route's shops: still to give first, then done, then the spare ones. */
export function CalendarPartyList({ parties }: { parties: CalendarParty[] }) {
  const due = parties.filter((p) => !p.spare);
  const left = due.filter((p) => !p.given);
  const done = due.filter((p) => p.given);
  const spare = parties.filter((p) => p.spare);
  const list = (items: CalendarParty[]) => (
    <ul className="space-y-2">
      {items.map((p) => (
        <Party key={p.id} party={p} />
      ))}
    </ul>
  );
  return (
    <div className="space-y-3">
      {left.length > 0 ? list(left) : <p className="rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800">All calendars on this route are given.</p>}
      {done.length > 0 && (
        <details className="rounded-xl bg-white p-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">Given ({done.length})</summary>
          <div className="mt-3">{list(done)}</div>
        </details>
      )}
      {spare.length > 0 && (
        <details className="rounded-xl bg-white p-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">Only if calendars are left ({spare.length})</summary>
          <div className="mt-3">{list(spare)}</div>
        </details>
      )}
    </div>
  );
}
