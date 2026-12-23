import { getIstNow } from "@/lib/istTime";

// The payment follow-up process, and what a party's history says should happen
// next. Pure functions: used by both the server and the browser.

export const FOLLOW_UP_STEPS = [
  { key: "VISIT", label: "Salesman visit", short: "Visit" },
  { key: "WHATSAPP", label: "Office WhatsApp", short: "WhatsApp" },
  { key: "CALL", label: "Office call", short: "Call" },
  { key: "OWNER", label: "Owner follow-up", short: "Owner" },
] as const;

export type FollowUpStep = (typeof FOLLOW_UP_STEPS)[number]["key"] | "NOTE";

export const OUTCOMES = {
  PROMISED: "Promised to pay",
  PAYMENT_RECEIVED: "Says paid / payment collected",
  SENT: "Message sent",
  SPOKE: "Spoke, no promise",
  NO_ANSWER: "Not reachable / not met",
  DISPUTE: "Bill dispute or problem",
  NOTE: "Note",
} as const;

// Saved only by the salesman follow-up screen, not offered in the follow-up form.
const COUNTER_OUTCOMES: Record<string, string> = {
  PAY_ONLINE: "Will send payment online",
  ORDER_YES: "Yes order",
  ORDER_NO: "No order",
};

export type FollowUpOutcome = keyof typeof OUTCOMES;

export function stepLabel(step: string): string {
  if (step === "ORDER") return "Order";
  return FOLLOW_UP_STEPS.find((s) => s.key === step)?.label ?? "Note";
}

export function outcomeLabel(outcome: string): string {
  return OUTCOMES[outcome as FollowUpOutcome] ?? COUNTER_OUTCOMES[outcome] ?? outcome;
}

/** A contact counts towards the current round for this many days. */
export const CYCLE_DAYS = 30;

/** Days until the next follow-up is expected after each step, unless staff pick a date. */
export const DEFAULT_GAP_DAYS: Record<FollowUpStep, number> = { VISIT: 1, WHATSAPP: 7, CALL: 7, OWNER: 7, NOTE: 7 };

export type FollowUpStatus = "BROKEN" | "DUE_TODAY" | "NOT_CONTACTED" | "WAITING" | "SCHEDULED";

export const STATUS_INFO: Record<FollowUpStatus, { label: string; tone: string }> = {
  BROKEN: { label: "Promise date passed", tone: "bg-red-100 text-red-800" },
  DUE_TODAY: { label: "Due today or overdue", tone: "bg-amber-100 text-amber-900" },
  NOT_CONTACTED: { label: "Not contacted", tone: "bg-slate-200 text-slate-800" },
  WAITING: { label: "Waiting for promise", tone: "bg-blue-100 text-blue-800" },
  SCHEDULED: { label: "Follow-up planned", tone: "bg-emerald-100 text-emerald-800" },
};

export const STATUS_ORDER: FollowUpStatus[] = ["BROKEN", "DUE_TODAY", "NOT_CONTACTED", "WAITING", "SCHEDULED"];

export interface FollowUpRecord {
  userName: string;
  step: string;
  outcome: string;
  note: string | null;
  /** "YYYY-MM-DD" */
  promisedDate: string | null;
  amount: number | null;
  /** "YYYY-MM-DD" */
  nextFollowUp: string | null;
  balanceAtEntry: number;
  /** ISO time */
  createdAt: string;
}

export interface FollowUpState {
  status: FollowUpStatus;
  /** The latest entry of any kind. */
  last: FollowUpRecord | null;
  /** Latest step contacted in the current round, e.g. "CALL". */
  currentStep: string | null;
  stepsDone: string[];
  promise: FollowUpRecord | null;
  /** "YYYY-MM-DD": the promised date, or the next planned follow-up. */
  nextDate: string | null;
}

export function istDateKey(at: Date = new Date()): string {
  return getIstNow(at).dateKey;
}

export function addDaysToKey(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * A promise stays open until a newer one replaces it, someone records the
 * payment, or every bill that existed when it was made has gone. While open, the
 * party is left alone until the promised date; from the next day it shows as
 * passed. The app cannot see payments, only uploads and what staff record.
 */
export function followUpState(
  records: FollowUpRecord[],
  oldestBill: Date | null,
  now: Date = new Date(),
): FollowUpState {
  const today = istDateKey(now);
  const newestFirst = [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Order answers sit in the same history but say nothing about payment.
  const paymentRecords = newestFirst.filter((r) => r.step !== "ORDER");
  const last = paymentRecords[0] ?? null;

  const cycleStart = now.getTime() - CYCLE_DAYS * 86_400_000;
  const recentContacts = paymentRecords.filter((r) => r.step !== "NOTE" && Date.parse(r.createdAt) >= cycleStart);
  const stepsDone = [...new Set(recentContacts.map((r) => r.step))];
  const latestContact = recentContacts[0] ?? null;

  let promise: FollowUpRecord | null = null;
  for (const r of paymentRecords) {
    if (r.outcome === "PAYMENT_RECEIVED") break;
    if (r.outcome === "PROMISED" && r.promisedDate) {
      promise = r;
      break;
    }
  }
  // Bill dates carry no time, so compare calendar days.
  if (promise && oldestBill && oldestBill.toISOString().slice(0, 10) > istDateKey(new Date(promise.createdAt))) {
    promise = null;
  }

  const base = { last, currentStep: latestContact?.step ?? null, stepsDone, promise };

  if (promise?.promisedDate) {
    const status: FollowUpStatus =
      promise.promisedDate < today ? "BROKEN" : promise.promisedDate === today ? "DUE_TODAY" : "WAITING";
    return { ...base, status, nextDate: promise.promisedDate };
  }

  if (!latestContact) return { ...base, status: "NOT_CONTACTED", nextDate: null };

  const nextDate =
    latestContact.nextFollowUp ??
    addDaysToKey(
      istDateKey(new Date(latestContact.createdAt)),
      DEFAULT_GAP_DAYS[latestContact.step as FollowUpStep] ?? 7,
    );
  return { ...base, status: nextDate <= today ? "DUE_TODAY" : "SCHEDULED", nextDate };
}

export function formatDayKey(key: string): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function formatStamp(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

export type PaymentResult = "PAYMENT_RECEIVED" | "PAY_ONLINE";
export type OrderResult = "ORDER_YES" | "ORDER_NO";

/** What was ticked for one party on the salesman follow-up screen. */
export interface CounterResult {
  payment: PaymentResult | null;
  order: OrderResult | null;
  notMet: boolean;
}

export const EMPTY_RESULT: CounterResult = { payment: null, order: null, notMet: false };

/**
 * The latest saved ticks. One save writes all its rows with the same time, so
 * only the newest set counts and an earlier answer is replaced, not mixed in.
 */
export function counterResult(rows: { step: string; outcome: string; createdAt: Date }[]): CounterResult {
  const mine = rows.filter(
    (r) =>
      (r.step === "OWNER" && ["PAYMENT_RECEIVED", "PAY_ONLINE", "NO_ANSWER"].includes(r.outcome)) ||
      (r.step === "ORDER" && ["ORDER_YES", "ORDER_NO"].includes(r.outcome)),
  );
  if (mine.length === 0) return EMPTY_RESULT;
  const newest = Math.max(...mine.map((r) => r.createdAt.getTime()));
  const result: CounterResult = { ...EMPTY_RESULT };
  for (const r of mine) {
    if (r.createdAt.getTime() !== newest) continue;
    if (r.outcome === "NO_ANSWER") result.notMet = true;
    else if (r.step === "ORDER") result.order = r.outcome as OrderResult;
    else result.payment = r.outcome as PaymentResult;
  }
  return result;
}
