"use client";

import { useState } from "react";
import Link from "next/link";
import { ClipboardCheck, BellRing } from "lucide-react";
import { completeReminder, type DueReminder } from "@/actions/fieldActions";
import { clsx } from "@/lib/clsx";

const KIND = { PAYMENT: "Payment", ORDER: "Order", ISSUE: "Pending issue" } as const;
const dayLabel = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

// The follow-ups the salesman left for himself that are due today or late.
export function DueReminders({ initial }: { initial: DueReminder[] }) {
  const [items, setItems] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  if (items.length === 0) return null;

  return (
    <section className="rounded-xl border border-violet-200 bg-violet-50 p-3">
      <h2 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-violet-900">
        <BellRing size={16} /> Follow-ups due ({items.length})
      </h2>
      <ul className="space-y-2">
        {items.map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm shadow-sm">
            <span className="min-w-0">
              <Link href={`/team/outstanding/party/${r.storeId}`} className="font-semibold text-blue-800 underline decoration-blue-200 underline-offset-2">
                {r.storeName}
              </Link>
              <span className={clsx("block text-xs font-semibold", r.overdue ? "text-red-700" : "text-violet-700")}>
                {KIND[r.kind]} · {r.overdue ? "was due " : "today · "}
                {r.overdue ? dayLabel(r.dueDate) : ""}
              </span>
              <span className="block break-words text-slate-700">{r.note}</span>
            </span>
            <button
              type="button"
              disabled={busy === r.id}
              onClick={async () => {
                setBusy(r.id);
                const res = await completeReminder(r.id);
                setBusy(null);
                if (res.ok) setItems((list) => list.filter((x) => x.id !== r.id));
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-violet-600 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              <ClipboardCheck size={13} /> Done
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
