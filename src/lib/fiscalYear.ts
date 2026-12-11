import { getIstDateParts, makeIstDateUtc } from "@/lib/istTime";

/** 1 April (IST midnight) that starts the financial year containing `at`. */
export function financialYearStart(at: Date = new Date()): Date {
  const { year, month } = getIstDateParts(at);
  // month is 0-based: April is 3.
  return makeIstDateUtc(month >= 3 ? year : year - 1, 3, 1);
}
