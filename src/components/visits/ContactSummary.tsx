import { CALL_RESULT_LABELS, NO_ORDER_LABELS, VISIT_RESULT_LABELS, type ContactResultValue } from "@/lib/contactResults";

const RESULT_STYLE: Record<ContactResultValue, string> = {
  MET_OWNER: "bg-green-100 text-green-800",
  OWNER_NOT_AVAILABLE: "bg-amber-100 text-amber-900",
  OWNER_BUSY: "bg-amber-100 text-amber-900",
  SHOP_CLOSED: "bg-red-100 text-red-800",
};

export const formatContactTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

export function ResultPill({ kind, result }: { kind: "visit" | "call"; result: ContactResultValue | null }) {
  if (!result) {
    return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">Not recorded</span>;
  }
  const labels = kind === "call" ? CALL_RESULT_LABELS : VISIT_RESULT_LABELS;
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${RESULT_STYLE[result]}`}>{labels[result]}</span>;
}

export function orderText(row: { hasOrder: boolean; noOrderReason: string | null; orderAmount?: number | null }): string {
  if (row.hasOrder) return row.orderAmount ? `Order ₹${row.orderAmount.toLocaleString("en-IN")}` : "Order taken";
  return row.noOrderReason ? `No order: ${NO_ORDER_LABELS[row.noOrderReason] ?? row.noOrderReason}` : "No order";
}
