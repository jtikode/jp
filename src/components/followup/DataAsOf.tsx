import type { DueData } from "@/lib/collections";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** When the dues were last uploaded, and how many parties still carry older figures. */
export function DataAsOf({ data }: { data: DueData }) {
  const older = data.parties.filter((p) => p.figuresFrom);
  const oldestUpload = older.map((p) => p.figuresFrom as string).sort()[0];
  return (
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      {data.updatedAt ? `Outstanding last uploaded on ${day(data.updatedAt)}.` : "No outstanding has been uploaded yet."}{" "}
      {older.length > 0 &&
        `${older.length} parties (₹${Math.round(older.reduce((s, p) => s + p.outstanding, 0)).toLocaleString("en-IN")}) still show older figures, from ${day(oldestUpload)}. `}
      Payments made after an upload are not included. Check MARG before pressing a shop for payment.
    </p>
  );
}
