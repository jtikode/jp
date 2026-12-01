import { getIstDateParts } from "@/lib/istTime";

// A party's colour comes from its OLDEST unpaid bill, by calendar month (IST):
// last month (or this month) is green, the month before is orange, anything
// older is red. The colours move on by themselves when the month changes.

export const AGE_BUCKETS = ["0–30 days", "31–60 days", "61–90 days", "Over 90 days"] as const;
/** Bills such as "Balance" or a blank number belong to no series. */
export const NO_SERIES = "No series";

export type DueColour = "green" | "orange" | "red" | "none";

export const DUE_COLOURS: DueColour[] = ["red", "orange", "green", "none"];

/** Checked together for colour-blind readability; always shown with a text label too. */
export const DUE_HEX: Record<DueColour, string> = {
  green: "#16a34a",
  orange: "#f59e0b",
  red: "#b91c1c",
  none: "#94a3b8",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Bill dates are stored as midnight UTC of the printed date, so their UTC month
 * is the month on the bill.
 */
export function dueColour(oldestBill: Date | string | null | undefined, now: Date = new Date()): DueColour {
  if (!oldestBill) return "none";
  const bill = new Date(oldestBill);
  const today = getIstDateParts(now);
  const monthsBack = today.year * 12 + today.month - (bill.getUTCFullYear() * 12 + bill.getUTCMonth());
  if (monthsBack <= 1) return "green";
  return monthsBack === 2 ? "orange" : "red";
}

/** Colour names with the months they currently stand for, e.g. "Orange · Oct". */
export function dueColourLabels(now: Date = new Date()): Record<DueColour, string> {
  const { month } = getIstDateParts(now);
  const name = (back: number) => MONTHS[(month - back + 24) % 12];
  return {
    green: `Green · ${name(1)}`,
    orange: `Orange · ${name(2)}`,
    red: `Red · ${name(3)} or older`,
    none: "No bill date",
  };
}

/** The oldest dated bill that still has money to collect (credits are ignored). */
export function oldestUnpaidBill(
  entries: { invoiceDate: Date | null; outstandingAmount: unknown }[],
): Date | null {
  let oldest: Date | null = null;
  for (const e of entries) {
    if (!e.invoiceDate || Number(e.outstandingAmount) <= 0) continue;
    if (!oldest || e.invoiceDate < oldest) oldest = e.invoiceDate;
  }
  return oldest;
}
