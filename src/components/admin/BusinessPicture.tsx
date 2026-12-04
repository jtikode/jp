import { Fragment } from "react";
import { Card } from "@/components/ui/Card";
import { loadBusinessLineOutstanding } from "@/lib/businessLines";
import { loadBusinessSnapshot } from "@/lib/businessSnapshot";

const BLUE = "#2a78d6";
const ORANGE = "#eb6834";
const SPLIT_COLOURS = ["#cfd8dc", "#8fa3ad", "#0b7a4b"];

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const lakh = (n: number) => `₹${(n / 100_000).toFixed(1)} lakh`;

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-lg font-bold text-slate-900">{children}</h2>;
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600">
      {items.map(([colour, label]) => (
        <span key={label} className="flex items-center gap-1.5">
          <i className="inline-block h-3 w-3 rounded-sm" style={{ background: colour }} />
          {label}
        </span>
      ))}
    </div>
  );
}

export async function BusinessPicture({ orgId }: { orgId: string }) {
  const [snapshot, { rows, total }] = await Promise.all([loadBusinessSnapshot(orgId), loadBusinessLineOutstanding(orgId)]);
  if (!snapshot) {
    return (
      <Card>
        <p className="text-sm text-slate-500">The business picture has not been loaded yet.</p>
      </Card>
    );
  }

  const live: Record<string, string> = {
    outstanding: lakh(total.outstanding),
    over60: lakh(total.over60),
    over90: lakh(total.over90),
    profitTimes: String(Math.round(total.outstanding / snapshot.yearlyProfit)),
  };
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (whole, key) => live[key] ?? whole);

  const widest = Math.max(1, ...rows.map((r) => r.outstanding));
  const monthMax = Math.max(1, ...snapshot.monthly.series.flatMap((s) => s.values));

  return (
    <div className="space-y-6">
      <Card>
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Confidential · written {snapshot.asOf}</p>
        <p className="mt-2 rounded-xl bg-slate-900 p-4 text-lg font-semibold text-white">{fill(snapshot.headline)}</p>
        <p className="mt-2 text-sm text-slate-500">{fill(snapshot.intro)}</p>

        <div className="mt-4 grid items-center gap-2 md:grid-cols-[1fr_auto_1fr_auto_1.4fr]">
          <div className="rounded-xl border-2 border-slate-900 p-3 text-center">
            <p className="font-bold text-slate-900">{snapshot.flow.from.title}</p>
            <p className="text-xs text-slate-500">{snapshot.flow.from.text}</p>
          </div>
          <span className="rotate-90 text-center text-xl text-slate-400 md:rotate-0" aria-hidden>→</span>
          <div className="rounded-xl bg-slate-900 p-3 text-center">
            <p className="font-bold text-white">{snapshot.flow.me.title}</p>
            <p className="text-xs text-slate-300">{snapshot.flow.me.text}</p>
          </div>
          <span className="rotate-90 text-center text-xl text-slate-400 md:rotate-0" aria-hidden>→</span>
          <div className="space-y-2">
            {snapshot.flow.to.map((b) => (
              <div key={b.title} className="rounded-xl border border-slate-300 p-2.5">
                <p className="text-sm font-bold text-slate-900">{b.title}</p>
                <p className="text-xs text-slate-500">{b.text}</p>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <Heading>The business in numbers</Heading>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {snapshot.numbers.map((n) => (
            <div key={n.label} className="rounded-xl bg-slate-100 p-4">
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{fill(n.value)}</p>
              <p className="text-xs text-slate-600">{fill(n.label)}</p>
            </div>
          ))}
        </div>

        <h3 className="mt-5 mb-2 font-bold text-slate-900">{snapshot.split.title}</h3>
        <div className="flex h-10 gap-0.5">
          {snapshot.split.parts.map((p, i) => (
            <div key={p.label} className="min-w-2 rounded" style={{ flex: p.amount, background: SPLIT_COLOURS[i] }} title={`₹${p.amount}: ${p.label}`} />
          ))}
        </div>
        <div className="mt-2">
          <Legend items={snapshot.split.parts.map((p, i) => [SPLIT_COLOURS[i], `₹${p.amount} ${p.label}`])} />
        </div>
        <p className="text-xs text-slate-500">{snapshot.split.note}</p>
        <p className="mt-3 text-sm text-slate-900">{snapshot.goal}</p>
      </Card>

      <Card>
        <Heading>Who owes us money</Heading>
        <p className="mb-3 text-sm text-slate-500">
          {inr(total.outstanding)} is waiting. {inr(total.over60)} is over 60 days old and {inr(total.over90)} is over 90.
        </p>
        <Legend items={[[BLUE, "Up to 60 days"], [ORANGE, "Over 60 days (late)"]]} />
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.key} className="grid gap-1 sm:grid-cols-[10rem_1fr_11rem] sm:items-center sm:gap-3">
              <p className="text-sm font-semibold text-slate-900">
                {r.label}
                <span className="block text-xs font-normal text-slate-500">{r.parties} parties</span>
              </p>
              <div className="flex h-5 gap-0.5">
                <div style={{ width: `${(Math.max(0, r.outstanding - r.over60) / widest) * 100}%`, background: BLUE }} />
                <div className="rounded-r" style={{ width: `${(r.over60 / widest) * 100}%`, background: ORANGE }} />
              </div>
              <p className="text-sm text-slate-900 tabular-nums sm:text-right">
                {lakh(r.outstanding)}
                <span className="block text-xs text-slate-500">{lakh(r.over60)} late</span>
              </p>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <Heading>{snapshot.monthly.title}</Heading>
        <Legend items={snapshot.monthly.series.map((s, i) => [i === 0 ? BLUE : ORANGE, s.name])} />
        <div className="flex h-48 items-end gap-1 border-b border-slate-200 pt-5 sm:gap-3">
          {snapshot.monthly.labels.map((label, m) => (
            <div key={label} className="flex h-full flex-1 items-end justify-center gap-0.5">
              {snapshot.monthly.series.map((s, i) => (
                <div
                  key={s.name}
                  className="relative w-1/2 max-w-7 rounded-t"
                  style={{ height: `${(s.values[m] / monthMax) * 100}%`, background: i === 0 ? BLUE : ORANGE }}
                  title={`${label} · ${s.name}: ${s.values[m]} lakh`}
                >
                  <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-[10px] text-slate-500">{Math.round(s.values[m])}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-1 text-center text-xs text-slate-500 sm:gap-3">
          {snapshot.monthly.labels.map((label) => (
            <span key={label} className="flex-1">{label}</span>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">{snapshot.monthly.note}</p>
      </Card>

      <Card>
        <Heading>What is going well</Heading>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {snapshot.good.map((g) => (
            <li key={g.title}>
              <span className="font-semibold text-slate-900">{g.title}:</span> {fill(g.text)}
            </li>
          ))}
        </ul>
        <h2 className="mt-5 mb-3 text-lg font-bold text-slate-900">The problems, in plain words</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {snapshot.problems.map((p, i) => (
            <div key={p.title} className="rounded-xl border border-slate-200 p-4">
              <p className="font-bold text-slate-900">{i + 1}. {p.title}</p>
              <p className="mt-1 text-sm text-slate-700">{fill(p.text)}</p>
              <p className="mt-1 text-sm text-slate-500">Why it matters: {fill(p.why)}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card className="overflow-x-auto">
        <Heading>The task list</Heading>
        <p className="mb-2 text-sm text-slate-500">{snapshot.tasksNote}</p>
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3">Task</th>
              <th className="py-2 pr-3">Who</th>
              <th className="py-2">Done when</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.tasks.map((group) => (
              <Fragment key={group.when}>
                <tr>
                  <th colSpan={3} scope="colgroup" className="bg-slate-900 px-2 py-1.5 text-white">{group.when}</th>
                </tr>
                {group.items.map((t) => (
                  <tr key={t.task} className="border-b border-slate-100 align-top">
                    <td className="py-2 pr-3 font-medium text-slate-900">{fill(t.task)}</td>
                    <td className="py-2 pr-3 text-slate-600">{t.who}</td>
                    <td className="py-2 text-slate-600">{fill(t.done)}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>

      <Card>
        <Heading>How to explain it</Heading>
        <div className="space-y-3">
          {snapshot.scripts.map((s) => (
            <div key={s.to}>
              <p className="text-sm font-bold text-slate-900">{s.to}</p>
              <p className="mt-1 rounded-xl bg-slate-100 p-3 text-sm text-slate-800">{fill(s.text)}</p>
            </div>
          ))}
        </div>
        <h3 className="mt-5 mb-2 font-bold text-slate-900">Questions you may get</h3>
        <dl className="divide-y divide-slate-100 text-sm">
          {snapshot.questions.map((q) => (
            <div key={q.q} className="grid gap-1 py-2 sm:grid-cols-[16rem_1fr] sm:gap-3">
              <dt className="font-semibold text-slate-900">{q.q}</dt>
              <dd className="text-slate-600">{fill(q.a)}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-5 mb-1 font-bold text-slate-900">Where the figures come from</h3>
        <ul className="list-disc space-y-1 pl-5 text-xs text-slate-500">
          {snapshot.sources.map((s) => (
            <li key={s}>{fill(s)}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
