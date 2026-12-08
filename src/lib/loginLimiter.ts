// Slows password guessing. Counts wrong attempts per account, per address and
// (for shop logins) overall. Kept in memory: a restart clears it, which is
// acceptable for slowing guessing down but is not a substitute for strong
// passwords.

export const LOCK_WINDOW_MS = 15 * 60 * 1000;
export const TOO_MANY_ATTEMPTS = "Too many wrong attempts. Try again after 15 minutes.";

export interface AttemptLimit {
  key: string;
  max: number;
}

const failures = new Map<string, { count: number; until: number }>();

export function isLocked(limits: AttemptLimit[], now = Date.now()): boolean {
  return limits.some(({ key, max }) => {
    const seen = failures.get(key);
    return !!seen && seen.until > now && seen.count >= max;
  });
}

export function recordFailure(limits: AttemptLimit[], now = Date.now()): void {
  // Stops a flood of made-up usernames from growing the map without bound.
  if (failures.size > 20_000) {
    for (const [key, value] of failures) if (value.until <= now) failures.delete(key);
  }
  for (const { key } of limits) {
    const seen = failures.get(key);
    // The window starts at the first wrong attempt and is not extended by later
    // ones, so a shared counter cannot be held shut forever by a slow trickle.
    if (seen && seen.until > now) seen.count += 1;
    else failures.set(key, { count: 1, until: now + LOCK_WINDOW_MS });
  }
}

export function clearFailures(key: string): void {
  failures.delete(key);
}

/** The limits that apply to one sign-in attempt. */
export function loginLimits(kind: "shop" | "staff" | "series", account: string, ip: string | null): AttemptLimit[] {
  const limits: AttemptLimit[] = [{ key: `${kind}:account:${account.trim().toLowerCase()}`, max: 8 }];
  if (ip) limits.push({ key: `${kind}:ip:${ip}`, max: 30 });
  // Shop IDs are short, so guessing can be spread across many IDs and
  // addresses. This caps the total.
  if (kind === "shop") limits.push({ key: "shop:all", max: 200 });
  return limits;
}
