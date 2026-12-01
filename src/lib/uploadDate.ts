// Reads a date from an uploaded Excel or CSV cell. These files write the day
// first, so `new Date(text)` must not be used on them: it reads 05-10-2026 as
// 10 May, and cannot read 31-10-2026 or an Excel date number at all.

const MONTH_NAMES = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

/** "Oct", "Sept" or "October" → 10. Anything else → undefined. */
function monthFromName(name: string): number | undefined {
  const lower = name.toLowerCase();
  if (lower.length < 3) return undefined;
  const index = MONTH_NAMES.findIndex((m) => m.startsWith(lower));
  return index < 0 ? undefined : index + 1;
}

/** Midnight UTC of that day, or undefined if there is no such day. */
function utcDay(yearText: string, month: number | undefined, day: number): Date | undefined {
  const year = yearText.length === 2 ? 2000 + Number(yearText) : Number(yearText);
  if (!month || year < 1990 || year > 2100) return undefined;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : undefined;
}

/** True for an empty cell, or a placeholder such as "  -   -". */
export function isBlankDate(raw: unknown): boolean {
  return /^[-/.\s]*$/.test(String(raw ?? ""));
}

/**
 * Accepts day-month-year (05-10-2026, 5/10/26, 05-Oct-26), year-month-day
 * (2026-10-05), "Oct 5, 2026" and Excel date numbers. With `monthOnly`, as used
 * for expiry, it also accepts 10/26 or Oct-2026 as the 1st of that month.
 * Returns undefined for anything else rather than guessing.
 */
export function parseUploadDate(raw: unknown, options: { monthOnly?: boolean } = {}): Date | undefined {
  // A time after the date ("05-10-2026 00:00:00") is ignored.
  const text = String(raw ?? "")
    .trim()
    .replace(/(?:\s+|T)\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:[AP]M|Z)?$/i, "");
  let m: RegExpMatchArray | null;

  // Excel stores a date cell as the number of days since 30 December 1899.
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(text)) * 86_400_000);
    return date.getUTCFullYear() >= 1990 && date.getUTCFullYear() <= 2100 ? date : undefined;
  }
  if ((m = text.match(/^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/))) {
    return utcDay(m[1], Number(m[3]), Number(m[4]));
  }
  if ((m = text.match(/^(\d{1,2})([-/. ])(\d{1,2})\2(\d{4}|\d{2})$/))) {
    return utcDay(m[4], Number(m[3]), Number(m[1]));
  }
  if ((m = text.match(/^(\d{1,2})[-/. ]?([a-z]+)[-/. ,]*(\d{4}|\d{2})$/i))) {
    return utcDay(m[3], monthFromName(m[2]), Number(m[1]));
  }
  if ((m = text.match(/^([a-z]+)[-. ]+(\d{1,2})[-, ]+(\d{4})$/i))) {
    return utcDay(m[3], monthFromName(m[1]), Number(m[2]));
  }
  if (options.monthOnly) {
    if ((m = text.match(/^(\d{1,2})[-/](\d{4}|\d{2})$/))) return utcDay(m[2], Number(m[1]) <= 12 ? Number(m[1]) : undefined, 1);
    if ((m = text.match(/^([a-z]+)[-/. ]*(\d{4}|\d{2})$/i))) return utcDay(m[2], monthFromName(m[1]), 1);
  }
  return undefined;
}
