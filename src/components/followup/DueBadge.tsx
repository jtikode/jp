import { DUE_HEX, dueColour, dueColourLabels, type DueColour } from "@/lib/dueAge";

const TINT: Record<DueColour, string> = {
  green: "bg-green-50 text-green-900 border-green-300",
  orange: "bg-amber-50 text-amber-900 border-amber-300",
  red: "bg-red-50 text-red-900 border-red-300",
  none: "bg-slate-50 text-slate-700 border-slate-300",
};

/** The party's colour, always with its words, so colour is never the only signal. */
export function DueColourPill({ colour, label }: { colour: DueColour; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${TINT[colour]}`}>
      <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: DUE_HEX[colour] }} />
      {label}
    </span>
  );
}

export function DueBadge({ oldestBill }: { oldestBill: Date | string | null }) {
  const colour = dueColour(oldestBill);
  return <DueColourPill colour={colour} label={dueColourLabels()[colour]} />;
}
