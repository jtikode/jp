import { db } from "@/lib/db";
import { itemKey, type YoyPeriod } from "@/lib/yoyParse";

// Year-on-year sales figures, kept in the business snapshot row under `yoy`,
// never in this repository.

export interface OmeeShop {
  name: string;
  code: string | null;
  lastQty: number;
  curQty: number;
}

export interface Yoy {
  last?: YoyPeriod;
  current?: YoyPeriod;
  /** Omee capsules by shop, a short window last year against this year. */
  omee?: { lastFrom: string; lastTo: string; curFrom: string; curTo: string; shops: OmeeShop[] };
}

export async function loadYoy(orgId: string): Promise<Yoy> {
  const row = await db.businessSnapshot.findUnique({ where: { orgId } });
  return (row?.content as unknown as { yoy?: Yoy } | null)?.yoy ?? {};
}

export const monthsIn = (p: { from: string; to: string }) =>
  Math.max(1, (Date.parse(p.to) - Date.parse(p.from)) / 86_400_000 + 1) / 30.4375;

/** Both reports cover the same calendar dates, a year apart. */
export const sameDates = (a: YoyPeriod, b: YoyPeriod) => a.from.slice(5) === b.from.slice(5) && a.to.slice(5) === b.to.slice(5);

/** Values are averages per month, so periods of different length compare. */
export interface Compared {
  name: string;
  company: string;
  last: number;
  cur: number;
  lastQty: number;
  curQty: number;
}

export function compareItems(last: YoyPeriod, current: YoyPeriod): Compared[] {
  const lm = monthsIn(last), cm = monthsIn(current);
  const map = new Map<string, Compared>();
  const row = (name: string, company: string) => {
    const key = itemKey(name);
    let r = map.get(key);
    if (!r) map.set(key, (r = { name, company, last: 0, cur: 0, lastQty: 0, curQty: 0 }));
    if (!r.company) r.company = company;
    return r;
  };
  for (const [name, company, qty, amount] of last.items) {
    const r = row(name, company);
    r.last += amount / lm;
    r.lastQty += qty / lm;
  }
  for (const [name, company, qty, amount] of current.items) {
    const r = row(name, company);
    r.cur += amount / cm;
    r.curQty += qty / cm;
  }
  return [...map.values()].filter((r) => r.last !== 0 || r.cur !== 0 || r.lastQty !== 0 || r.curQty !== 0);
}

export function compareCompanies(items: Compared[]) {
  const map = new Map<string, { name: string; last: number; cur: number; stopped: number; stoppedValue: number }>();
  for (const i of items) {
    const name = i.company || "(company not known)";
    let c = map.get(name);
    if (!c) map.set(name, (c = { name, last: 0, cur: 0, stopped: 0, stoppedValue: 0 }));
    c.last += i.last;
    c.cur += i.cur;
    if (i.lastQty > 0 && i.curQty <= 0) {
      c.stopped += 1;
      c.stoppedValue += i.last;
    }
  }
  return [...map.values()];
}
