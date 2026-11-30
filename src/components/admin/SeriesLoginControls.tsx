"use client";

import { useState, useTransition, type FormEvent } from "react";
import { createSeriesLogin, setSeriesLoginSeries } from "@/actions/seriesLoginActions";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

export interface SeriesOption {
  series: string;
  bills: number;
  amount: number;
}

function SeriesTicks({
  options,
  chosen,
  onChange,
  showTotals,
}: {
  options: SeriesOption[];
  chosen: string[];
  onChange: (next: string[]) => void;
  showTotals?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = chosen.includes(o.series);
        return (
          <label
            key={o.series}
            className={
              on
                ? "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 border-blue-600 bg-blue-50 px-3 text-sm"
                : "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 border-slate-200 px-3 text-sm"
            }
          >
            <input
              type="checkbox"
              checked={on}
              onChange={() => onChange(on ? chosen.filter((s) => s !== o.series) : [...chosen, o.series])}
            />
            <span className="font-semibold text-slate-900">{o.series}</span>
            {showTotals && (
              <span className="text-xs text-slate-500">
                {o.bills} bills · ₹{Math.round(o.amount).toLocaleString("en-IN")}
              </span>
            )}
          </label>
        );
      })}
    </div>
  );
}

export function NewSeriesLoginForm({ options }: { options: SeriesOption[] }) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [series, setSeries] = useState<string[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const result = await createSeriesLogin({ name, username, password, series });
      if (!result.ok) {
        setMessage({ ok: false, text: result.error ?? "Could not create the login." });
        return;
      }
      setMessage({ ok: true, text: `Login "${username.trim().toLowerCase()}" created for ${series.join(", ")}.` });
      setName("");
      setUsername("");
      setPassword("");
      setSeries([]);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name of person or company" required />
        <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" autoComplete="off" required />
        <Input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password (min 6)"
          autoComplete="new-password"
          required
        />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-700">Series this login can see</legend>
        <SeriesTicks options={options} chosen={series} onChange={setSeries} showTotals />
      </fieldset>
      <Button type="submit" disabled={pending}>
        {pending ? "Creating..." : "Create login"}
      </Button>
      {message && (
        <p className={message.ok ? "text-sm font-medium text-green-700" : "text-sm font-medium text-red-600"}>{message.text}</p>
      )}
    </form>
  );
}

export function SeriesEditor({ loginId, current, options }: { loginId: string; current: string[]; options: SeriesOption[] }) {
  const [series, setSeries] = useState(current);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const changed = [...series].sort().join() !== [...current].sort().join();

  return (
    <div className="space-y-2">
      <SeriesTicks
        options={options}
        chosen={series}
        onChange={(next) => {
          setSeries(next);
          setMessage(null);
        }}
      />
      {changed && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await setSeriesLoginSeries(loginId, series);
              setMessage(result.ok ? { ok: true, text: "Saved." } : { ok: false, text: result.error ?? "Could not save." });
            })
          }
          className="text-sm font-semibold text-green-700 hover:underline disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save series"}
        </button>
      )}
      {message && (
        <p className={message.ok ? "text-xs font-medium text-green-700" : "text-xs font-medium text-red-600"}>{message.text}</p>
      )}
    </div>
  );
}
