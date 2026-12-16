// Whom was reached at the shop, and why there was no order. Shared by the visit
// form, the call form, a party's history and the tag filters. No server code
// here, so client components can import it.

export const CONTACT_RESULTS = ["MET_OWNER", "OWNER_NOT_AVAILABLE", "OWNER_BUSY", "SHOP_CLOSED"] as const;
export type ContactResultValue = (typeof CONTACT_RESULTS)[number];

export const VISIT_RESULT_LABELS: Record<ContactResultValue, string> = {
  MET_OWNER: "Met owner",
  OWNER_NOT_AVAILABLE: "Owner not there",
  OWNER_BUSY: "Owner busy",
  SHOP_CLOSED: "Shop closed",
};

export const CALL_RESULT_LABELS: Record<ContactResultValue, string> = {
  MET_OWNER: "Spoke to owner",
  OWNER_NOT_AVAILABLE: "Owner not there",
  OWNER_BUSY: "Owner busy",
  SHOP_CLOSED: "No answer / shop closed",
};

export const NO_ORDER_LABELS: Record<string, string> = {
  STORE_CLOSED: "Store closed",
  NO_STOCK_NEEDED: "No stock needed",
  OWNER_NOT_AVAILABLE: "Owner not available",
  PAYMENT_DISPUTE: "Payment dispute",
  COMPETITOR_STOCKED: "Competitor stocked",
  OTHER: "Other",
};

// Records made before "whom did you meet" was asked only tell us something when
// the no-order reason itself said so.
export function effectiveResult(row: {
  contactResult: ContactResultValue | null;
  noOrderReason: string | null;
}): ContactResultValue | null {
  if (row.contactResult) return row.contactResult;
  if (row.noOrderReason === "OWNER_NOT_AVAILABLE") return "OWNER_NOT_AVAILABLE";
  if (row.noOrderReason === "STORE_CLOSED") return "SHOP_CLOSED";
  return null;
}
