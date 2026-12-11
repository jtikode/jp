"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { completeReminder } from "@/actions/fieldActions";

export function ReminderDoneButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const res = await completeReminder(id);
        if (res.ok) router.refresh();
        else setBusy(false);
      }}
      className="rounded-md border border-green-600 bg-white px-2.5 py-1 text-xs font-semibold text-green-700 disabled:opacity-50"
    >
      {busy ? "…" : "Mark done"}
    </button>
  );
}
