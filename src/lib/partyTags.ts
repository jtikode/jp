// The tags a medical can be filtered by. They are all worked out from visits,
// calls and bills, so nobody has to add or remove them by hand. Client-safe.

import { CONTACT_RESULTS, NO_ORDER_LABELS, VISIT_RESULT_LABELS, type ContactResultValue } from "@/lib/contactResults";
import type { DueColour } from "@/lib/dueAge";

export const STALE_VISIT_DAYS = 30;

export interface TagDef {
  key: string;
  label: string;
}

export const TAG_GROUPS: { label: string; tags: TagDef[] }[] = [
  {
    label: "Last visit or call",
    tags: CONTACT_RESULTS.map((r) => ({ key: `result:${r}`, label: VISIT_RESULT_LABELS[r] })),
  },
  {
    label: "Order on that visit or call",
    tags: [
      { key: "order:TAKEN", label: "Order taken" },
      ...["NO_STOCK_NEEDED", "PAYMENT_DISPUTE", "COMPETITOR_STOCKED", "OTHER"].map((r) => ({
        key: `order:${r}`,
        label: NO_ORDER_LABELS[r],
      })),
    ],
  },
  {
    label: "Needs attention",
    tags: [
      { key: "owner-missed", label: "Owner missed 2+ times in a row" },
      { key: "stale", label: `No visit in ${STALE_VISIT_DAYS} days` },
      { key: "never", label: "Never visited" },
    ],
  },
  {
    label: "Payment",
    tags: [
      { key: "due:red", label: "Red dues" },
      { key: "due:orange", label: "Orange dues" },
      { key: "due:green", label: "Green dues" },
    ],
  },
];

export function partyTags(input: {
  // Newest first.
  contacts: { result: ContactResultValue | null; hasOrder: boolean; noOrderReason: string | null }[];
  lastVisit: Date | null;
  outstanding: number;
  colour: DueColour;
  now: Date;
}): string[] {
  const tags: string[] = [];
  const last = input.contacts[0];
  if (last) {
    if (last.result) tags.push(`result:${last.result}`);
    if (last.hasOrder) tags.push("order:TAKEN");
    else if (last.noOrderReason) tags.push(`order:${last.noOrderReason}`);
  }

  const known = input.contacts.filter((c) => c.result !== null);
  if (known.length >= 2 && known[0].result !== "MET_OWNER" && known[1].result !== "MET_OWNER") tags.push("owner-missed");

  if (!input.lastVisit) tags.push("never");
  else if (input.now.getTime() - input.lastVisit.getTime() > STALE_VISIT_DAYS * 86_400_000) tags.push("stale");

  if (input.outstanding > 0 && input.colour !== "none") tags.push(`due:${input.colour}`);
  return tags;
}

/** Tags in one group widen the search; tags from different groups narrow it. */
export function matchesTags(tags: string[], selected: string[]): boolean {
  return TAG_GROUPS.every((group) => {
    const wanted = group.tags.map((t) => t.key).filter((k) => selected.includes(k));
    return wanted.length === 0 || wanted.some((k) => tags.includes(k));
  });
}
