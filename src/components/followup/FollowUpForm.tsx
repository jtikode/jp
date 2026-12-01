"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { addFollowUp, type AddFollowUpInput } from "@/actions/followUpActions";
import {
  DEFAULT_GAP_DAYS,
  FOLLOW_UP_STEPS,
  OUTCOMES,
  addDaysToKey,
  type FollowUpOutcome,
  type FollowUpStep,
} from "@/lib/followUp";

const CONTACT: FollowUpOutcome[] = ["PROMISED", "PAYMENT_RECEIVED", "SPOKE", "NO_ANSWER", "DISPUTE"];

const OUTCOMES_FOR: Record<FollowUpStep, FollowUpOutcome[]> = {
  VISIT: CONTACT,
  WHATSAPP: ["SENT", "PROMISED", "PAYMENT_RECEIVED", "DISPUTE"],
  CALL: CONTACT,
  OWNER: CONTACT,
  NOTE: ["NOTE"],
};

const field =
  "min-h-11 w-full rounded-lg border-2 border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none";

export function FollowUpForm({ storeId, role, today }: { storeId: string; role: "ADMIN" | "SALESMAN" | "TELECALLER"; today: string }) {
  const router = useRouter();
  const firstStep: FollowUpStep = role === "SALESMAN" ? "VISIT" : "CALL";
  const [step, setStep] = useState<FollowUpStep>(firstStep);
  const [outcome, setOutcome] = useState<FollowUpOutcome | "">("");
  const [promisedDate, setPromisedDate] = useState("");
  const [amount, setAmount] = useState("");
  const [nextFollowUp, setNextFollowUp] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const chosen: FollowUpOutcome | "" = step === "NOTE" ? "NOTE" : outcome;
  const nextValue = nextFollowUp ?? addDaysToKey(today, DEFAULT_GAP_DAYS[step]);
  const steps = [...FOLLOW_UP_STEPS.filter((s) => s.key !== "OWNER" || role === "ADMIN"), { key: "NOTE" as const, label: "Note only" }];

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!chosen) {
      setMessage({ ok: false, text: "Choose what happened." });
      return;
    }
    setMessage(null);
    const input: AddFollowUpInput = {
      storeId,
      step,
      outcome: chosen,
      note: note.trim() || undefined,
      promisedDate: chosen === "PROMISED" && promisedDate ? promisedDate : undefined,
      amount: (chosen === "PROMISED" || chosen === "PAYMENT_RECEIVED") && amount ? Number(amount) : undefined,
      nextFollowUp: chosen !== "PROMISED" && step !== "NOTE" && nextValue ? nextValue : undefined,
    };
    startTransition(async () => {
      try {
        const result = await addFollowUp(input);
        if (!result.ok) {
          setMessage({ ok: false, text: result.error ?? "Could not save." });
          return;
        }
        setMessage({ ok: true, text: "Update saved. All staff can see it." });
        setOutcome("");
        setPromisedDate("");
        setAmount("");
        setNextFollowUp(null);
        setNote("");
        router.refresh();
      } catch {
        setMessage({ ok: false, text: "Could not save. Check the internet, or sign in again if you have been away." });
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          What was done
          <select
            className={`${field} mt-1`}
            value={step}
            onChange={(e) => {
              setStep(e.target.value as FollowUpStep);
              setOutcome("");
              setNextFollowUp(null);
            }}
          >
            {steps.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {step !== "NOTE" && (
          <label className="text-sm font-medium text-slate-700">
            What happened
            <select className={`${field} mt-1`} value={outcome} onChange={(e) => setOutcome(e.target.value as FollowUpOutcome | "")} required>
              <option value="">Choose…</option>
              {OUTCOMES_FOR[step].map((o) => (
                <option key={o} value={o}>
                  {OUTCOMES[o]}
                </option>
              ))}
            </select>
          </label>
        )}
        {chosen === "PROMISED" && (
          <label className="text-sm font-medium text-slate-700">
            Promised date
            <input type="date" className={`${field} mt-1`} min={today} value={promisedDate} onChange={(e) => setPromisedDate(e.target.value)} required />
          </label>
        )}
        {(chosen === "PROMISED" || chosen === "PAYMENT_RECEIVED") && (
          <label className="text-sm font-medium text-slate-700">
            {chosen === "PROMISED" ? "Promised amount (₹, optional)" : "Amount (₹, optional)"}
            <input type="number" inputMode="decimal" min="1" step="any" className={`${field} mt-1`} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
        )}
        {chosen !== "PROMISED" && step !== "NOTE" && (
          <label className="text-sm font-medium text-slate-700">
            Next follow-up
            <input type="date" className={`${field} mt-1`} min={today} value={nextValue} onChange={(e) => setNextFollowUp(e.target.value)} />
          </label>
        )}
      </div>
      <label className="block text-sm font-medium text-slate-700">
        {step === "NOTE" ? "Note" : "Note (optional)"}
        <textarea className={`${field} mt-1 py-2`} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} required={step === "NOTE"} />
      </label>
      <button type="submit" disabled={pending} className="min-h-11 w-full rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
        {pending ? "Saving..." : "Save update"}
      </button>
      {message && (
        <p role="status" className={message.ok ? "text-sm font-medium text-green-700" : "text-sm font-medium text-red-600"}>
          {message.text}
        </p>
      )}
    </form>
  );
}
