import {
  FOLLOW_UP_STEPS,
  STATUS_INFO,
  formatDayKey,
  type FollowUpState,
} from "@/lib/followUp";

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** Visit → WhatsApp → Call → Owner, ticked for the steps done in the current round. */
export function FollowUpTracker({ state }: { state: FollowUpState }) {
  return (
    <ol className="grid grid-cols-4 gap-1" aria-label="Follow-up steps done in the last 30 days">
      {FOLLOW_UP_STEPS.map((s) => {
        const done = state.stepsDone.includes(s.key);
        const current = state.currentStep === s.key;
        return (
          <li
            key={s.key}
            aria-current={current ? "step" : undefined}
            className={
              done
                ? `rounded-md border px-1 py-1 text-center text-[11px] font-semibold text-white ${current ? "border-blue-900 bg-blue-800" : "border-blue-600 bg-blue-600"}`
                : "rounded-md border border-dashed border-slate-300 px-1 py-1 text-center text-[11px] font-medium text-slate-500"
            }
          >
            {done ? "✓ " : ""}
            {s.short}
          </li>
        );
      })}
    </ol>
  );
}

export function FollowUpStatusPill({ state }: { state: FollowUpState }) {
  const info = STATUS_INFO[state.status];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${info.tone}`}>{info.label}</span>;
}

/** The promise or next date behind a status, in words. */
export function followUpDateLine(state: FollowUpState): string {
  if (state.promise?.promisedDate) {
    const amount = state.promise.amount ? ` ${rupees(state.promise.amount)}` : "";
    return `Promised${amount} by ${formatDayKey(state.promise.promisedDate)}`;
  }
  return state.nextDate ? `Next follow-up ${formatDayKey(state.nextDate)}` : "No follow-up in the last 30 days";
}
