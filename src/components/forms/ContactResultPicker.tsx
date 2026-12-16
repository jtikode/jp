"use client";

import { CONTACT_RESULTS, type ContactResultValue } from "@/lib/contactResults";

/** "Whom did you meet?" as four large buttons; one must be chosen. */
export function ContactResultPicker({
  question,
  labels,
  value,
  onChange,
}: {
  question: string;
  labels: Record<ContactResultValue, string>;
  value: ContactResultValue | "";
  onChange: (value: ContactResultValue) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-slate-700">{question}</legend>
      <div className="grid grid-cols-2 gap-2">
        {CONTACT_RESULTS.map((r) => (
          <label
            key={r}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 px-3 py-2 text-sm font-semibold ${
              value === r ? "border-blue-700 bg-blue-50 text-blue-900" : "border-slate-200 bg-white text-slate-700"
            }`}
          >
            <input type="radio" name="contactResult" value={r} required checked={value === r} onChange={() => onChange(r)} />
            {labels[r]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
