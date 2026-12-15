// Small hand-drawn SVG charts for the Sales reports tab. Server-rendered, no library.
// Hover (or long-press) on any mark shows its figure through the <title> tooltip.

export const CHART_COLOURS = ["#2a78d6", "#eb6834", "#0b7a4b", "#7c5cbf", "#8fa3ad"];

function niceMax(max: number): number {
  if (max <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const f = max / pow;
  return ([1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find((step) => f <= step + 1e-9) ?? 10) * pow;
}

export function Legend({ items }: { items: { name: string; colour: string; dashed?: boolean }[] }) {
  if (items.length < 2) return null;
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map((i) => (
        <span key={i.name} className="flex items-center gap-1.5">
          <i className="inline-block h-0.5 w-4 rounded" style={{ background: i.colour, opacity: i.dashed ? 0.6 : 1 }} />
          {i.name}
        </span>
      ))}
    </div>
  );
}

interface LineSeries {
  name: string;
  colour: string;
  values: (number | null)[];
  dashed?: boolean;
}

export function LineChart({ labels, series, format, yFormat, height = 220 }: { labels: string[]; series: LineSeries[]; format: (n: number) => string; yFormat: (n: number) => string; height?: number }) {
  const W = 560, H = height, L = 44, R = 12, T = 12, B = 26;
  const all = series.flatMap((s) => s.values).filter((v): v is number => v != null);
  const hi = niceMax(Math.max(0, ...all));
  const lo = Math.min(0, ...all);
  const span = hi - lo || 1;
  const x = (i: number) => L + (labels.length <= 1 ? 0 : (i / (labels.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - lo) / span) * (H - T - B);
  const ticks = [0, 1, 2, 3, 4].map((k) => lo + (span * k) / 4);
  return (
    <div>
      <Legend items={series.map((s) => ({ name: s.name, colour: s.colour, dashed: s.dashed }))} />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-3xl" role="img" aria-label={series.map((s) => s.name).join(", ")}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#64748b">{yFormat(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => (
          <text key={l + i} x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="#64748b">{l}</text>
        ))}
        {series.map((s) => {
          const pts = s.values.map((v, i) => (v == null ? null : ([x(i), y(v)] as const)));
          const path = pts.reduce<string>((d, p, i) => (p ? `${d}${pts[i - 1] ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}` : d), "");
          return (
            <g key={s.name}>
              <path d={path} fill="none" stroke={s.colour} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} strokeLinejoin="round" strokeLinecap="round" opacity={s.dashed ? 0.7 : 1} />
              {pts.map((p, i) => p && (
                <circle key={i} cx={p[0]} cy={p[1]} r={3.5} fill={s.colour} stroke="#fff" strokeWidth={1.5}>
                  <title>{`${s.name} · ${labels[i]}: ${format(s.values[i] as number)}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function BarChart({ labels, series, format, yFormat, height = 220, highlightLast = false }: { labels: string[]; series: { name: string; colour: string; values: (number | null)[] }[]; format: (n: number) => string; yFormat: (n: number) => string; height?: number; highlightLast?: boolean }) {
  const W = 560, H = height, L = 44, R = 8, T = 16, B = 26;
  const all = series.flatMap((s) => s.values).filter((v): v is number => v != null);
  const hi = niceMax(Math.max(0, ...all));
  const lo = Math.min(0, ...all);
  const span = hi - lo || 1;
  const y = (v: number) => T + (1 - (v - lo) / span) * (H - T - B);
  const slot = (W - L - R) / labels.length;
  const bw = Math.max(4, Math.min(34, (slot * 0.72) / series.length));
  const ticks = [0, 1, 2, 3, 4].map((k) => lo + (span * k) / 4);
  return (
    <div>
      <Legend items={series.map((s) => ({ name: s.name, colour: s.colour }))} />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-3xl" role="img" aria-label={series.map((s) => s.name).join(", ")}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#64748b">{yFormat(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => {
          const cx = L + slot * i + slot / 2;
          return (
            <g key={l + i}>
              <text x={cx} y={H - 8} textAnchor="middle" fontSize={labels.length > 9 ? 10 : 11} fill="#64748b">{l}</text>
              {series.map((s, k) => {
                const v = s.values[i];
                if (v == null) return null;
                const x0 = cx - (bw * series.length) / 2 + bw * k;
                const top = y(Math.max(v, 0)), bottom = y(Math.min(v, 0));
                const last = highlightLast && i === labels.length - 1;
                return (
                  <rect key={s.name} x={x0} y={top} width={bw - 2} height={Math.max(1, bottom - top)} rx={2} fill={last ? "#eb6834" : s.colour}>
                    <title>{`${s.name} · ${l}: ${format(v)}`}</title>
                  </rect>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function StackedBars({ labels, parts, format, yFormat, height = 240 }: { labels: string[]; parts: { name: string; values: number[] }[]; format: (n: number) => string; yFormat: (n: number) => string; height?: number }) {
  const W = 560, H = height, L = 44, R = 8, T = 12, B = 26;
  const totals = labels.map((_, i) => parts.reduce((a, p) => a + Math.max(0, p.values[i] ?? 0), 0));
  const hi = niceMax(Math.max(0, ...totals));
  const y = (v: number) => T + (1 - v / hi) * (H - T - B);
  const slot = (W - L - R) / labels.length;
  const bw = Math.min(40, slot * 0.7);
  const ticks = [0, 1, 2, 3, 4].map((k) => (hi * k) / 4);
  return (
    <div>
      <Legend items={parts.map((p, i) => ({ name: p.name, colour: CHART_COLOURS[i % CHART_COLOURS.length] }))} />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-3xl" role="img" aria-label="Monthly sale by business line">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#64748b">{yFormat(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => {
          const cx = L + slot * i + slot / 2;
          let acc = 0;
          return (
            <g key={l + i}>
              <text x={cx} y={H - 8} textAnchor="middle" fontSize={labels.length > 9 ? 10 : 11} fill="#64748b">{l}</text>
              {parts.map((p, k) => {
                const v = Math.max(0, p.values[i] ?? 0);
                if (!v) return null;
                const top = y(acc + v), h = y(acc) - y(acc + v);
                acc += v;
                return (
                  <rect key={p.name} x={cx - bw / 2} y={top} width={bw} height={Math.max(1, h - 1.5)} fill={CHART_COLOURS[k % CHART_COLOURS.length]}>
                    <title>{`${p.name} · ${l}: ${format(v)}`}</title>
                  </rect>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** A tiny trend line for a table row. `mark` is the index to dot, if any. */
export function Sparkline({ values, mark, colour = "#2a78d6", width = 110, height = 26 }: { values: (number | null)[]; mark?: number; colour?: string; width?: number; height?: number }) {
  const nums = values.filter((v): v is number => v != null);
  if (nums.length < 2) return <span className="text-slate-300">-</span>;
  const hi = Math.max(...nums), lo = Math.min(...nums, 0);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => (v == null ? null : ([(i / (values.length - 1)) * (width - 6) + 3, height - 3 - ((v - lo) / span) * (height - 6)] as const)));
  const d = pts.reduce<string>((acc, p, i) => (p ? `${acc}${pts[i - 1] ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}` : acc), "");
  const end = mark != null ? pts[mark] : [...pts].reverse().find(Boolean);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      <path d={d} fill="none" stroke={colour} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      {end && <circle cx={end[0]} cy={end[1]} r={2.6} fill={colour} />}
    </svg>
  );
}

/** Horizontal share bar used inside tables. */
export function ShareBar({ pct, colour = "#2a78d6" }: { pct: number; colour?: string }) {
  return (
    <span className="inline-block h-2 w-24 overflow-hidden rounded bg-slate-100 align-middle">
      <span className="block h-full rounded" style={{ width: `${Math.max(1, Math.min(100, pct))}%`, background: colour }} />
    </span>
  );
}
