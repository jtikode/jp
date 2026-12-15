import { Card } from "@/components/ui/Card";
import { loadBusinessLineOutstanding } from "@/lib/businessLines";
import { MONTHS } from "@/lib/salesStats";
import { loadSalesStats } from "@/lib/salesStats";
import {
  businessLines,
  cashMonthly,
  cashRows,
  change,
  companyRows,
  freeByMonth,
  freeTotals,
  gpByCity,
  gpSummary,
  lineMonthly,
  monthCompare,
  monthLabel,
  money,
  moneyMonths,
  moneyDelta,
  moneyShort,
  monthsWithData,
  prevFy,
  purchaseRows,
  returnsMonthly,
  routeRows,
  rupees,
  seriesLabel,
  signed,
  sum,
  yearlyRows,
} from "@/lib/salesReports";
import { BarChart, CHART_COLOURS, LineChart, ShareBar, Sparkline, StackedBars } from "@/components/admin/SalesCharts";

const BLUE = CHART_COLOURS[0];
const ORANGE = CHART_COLOURS[1];
const GREY = CHART_COLOURS[4];

const REPORTS = [
  ["r1", "Yearly sales"],
  ["r2", "This year vs last year"],
  ["r3", "Business lines"],
  ["r4", "Cash, credit, returns"],
  ["r5", "Routes"],
  ["r6", "Top parties"],
  ["r7", "Gross profit by party"],
  ["r8", "Companies"],
  ["r9", "Sale vs purchase"],
  ["r10", "Money position"],
  ["r11", "Free quantity"],
] as const;

function Delta({ value, digits = 1 }: { value: number | null; digits?: number }) {
  if (value == null) return <span className="text-slate-400">-</span>;
  const tone = value > 0.05 ? "text-green-700" : value < -0.05 ? "text-red-600" : "text-slate-500";
  return <span className={`font-semibold tabular-nums ${tone}`}>{signed(value, digits)}</span>;
}

function Section({ id, title, lead, children }: { id: string; title: string; lead: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4">
      <Card>
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        <p className="mt-1 mb-4 text-sm text-slate-600">{lead}</p>
        {children}
      </Card>
    </section>
  );
}

const Th = ({ children, right = false }: { children?: React.ReactNode; right?: boolean }) => (
  <th className={`px-2 py-2 text-xs font-semibold tracking-wide text-slate-500 uppercase ${right ? "text-right" : ""}`}>{children}</th>
);
const Td = ({ children, right = false, strong = false }: { children?: React.ReactNode; right?: boolean; strong?: boolean }) => (
  <td className={`px-2 py-2 ${right ? "text-right tabular-nums" : ""} ${strong ? "font-semibold text-slate-900" : "text-slate-700"}`}>{children}</td>
);
function Table({ head, children }: { head: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="border-b border-slate-200">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}
function More({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="mt-3 rounded-xl border border-slate-200 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-blue-700">{label}</summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
const Note = ({ children }: { children: React.ReactNode }) => <p className="mt-3 text-xs text-slate-500">{children}</p>;

const fyShort = (fy: string) => fy.slice(2);

export async function SalesReports({ orgId }: { orgId: string }) {
  const [stats, { total: owed }] = await Promise.all([loadSalesStats(orgId), loadBusinessLineOutstanding(orgId)]);
  if (!stats) {
    return (
      <Card>
        <p className="text-sm text-slate-500">The sales statistics have not been loaded yet.</p>
      </Card>
    );
  }

  const fy = stats.latestFy;
  const last = prevFy(fy);
  const dataMonths = monthsWithData(stats, fy);
  const lastMonth = dataMonths[dataMonths.length - 1] ?? 0;

  // 1
  const years = yearlyRows(stats);
  const thisYear = years.find((y) => y.fy === fy);
  const biggest = years.filter((y) => y.months === 12).sort((a, b) => b.total - a.total)[0];
  // 2
  const cmp = monthCompare(stats);
  const ytdCur = sum(dataMonths.map((m) => cmp.rows[m].cur));
  const ytdPrev = sum(dataMonths.map((m) => cmp.rows[m].prev));
  const below = dataMonths.filter((m) => (cmp.rows[m].cur ?? 0) < (cmp.rows[m].prev ?? 0));
  // 3
  const lines = businessLines(stats);
  const topLines = lines.rows.filter((r) => r.series !== "OTHER" && r.cur > 0).slice(0, 4).map((r) => r.series);
  const lineChart = lineMonthly(stats, topLines);
  // 4
  const cash = cashRows(stats);
  // 5
  const routes = routeRows(stats);
  const realRoutes = routes.rows.filter((r) => !r.isLine);
  const falling = realRoutes.filter((r) => r.prev >= 100_000 && r.cur < r.prev).sort((a, b) => a.cur - a.prev - (b.cur - b.prev)).slice(0, 5);
  const rising = realRoutes.filter((r) => r.cur > r.prev).sort((a, b) => b.cur - b.prev - (a.cur - a.prev)).slice(0, 5);
  const sparkMark = 11 + routes.months.length; // last month of the 12 + n sparkline
  // 6
  const parties = stats.partyList.slice().sort((a, b) => b.amount - a.amount);
  const partyTotal = sum(parties.map((p) => p.amount));
  const top10 = sum(parties.slice(0, 10).map((p) => p.amount));
  const top50 = sum(parties.slice(0, 50).map((p) => p.amount));
  // 7
  const gp = gpSummary(stats);
  const gpLast = stats.gp[stats.gp.length - 1];
  const gpBest = gpLast.rows.slice().sort((a, b) => b.gp - a.gp).slice(0, 15);
  const gpThin = gpLast.rows.filter((p) => p.bill >= 100_000).map((p) => ({ ...p, pct: (p.gp / p.bill) * 100 })).sort((a, b) => a.pct - b.pct).slice(0, 12);
  const gpCities = gpByCity(gpLast.rows).slice(0, 10);
  // 8
  const cos = companyRows(stats);
  // 9
  const pur = purchaseRows(stats);
  // 10
  const mm = moneyMonths(stats);
  const ratio = stats.ratio.filter((r) => r.debtors && r.sale).sort((a, b) => a.fy.localeCompare(b.fy));
  // 11
  const freeNow = freeTotals(stats, fy), freeLast = freeTotals(stats, last);
  const freeCos = cos.rows.filter((r) => r.amount >= 500_000).sort((a, b) => b.freePct - a.freePct).slice(0, 10);

  return (
    <div className="space-y-6">
      <Card>
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Confidential · from the JP STATS workbook</p>
        <p className="mt-2 rounded-xl bg-slate-900 p-4 text-lg font-semibold text-white">
          {fy} so far ({lastMonth + 1} months, to {monthLabel(fy, lastMonth)}): sales {money(thisYear?.total ?? 0)}, {change(ytdCur, ytdPrev) == null ? "" : `${signed(change(ytdCur, ytdPrev))} against the same months last year`}.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile label={`Sales ${fyShort(fy)} so far`} value={money(ytdCur)} sub={`last year same months ${money(ytdPrev)}`} />
          <Tile label="Bills so far" value={sum(lines.rows.map((r) => r.bills)).toLocaleString("en-IN")} sub={`${lines.total && sum(lines.rows.map((r) => r.bills)) ? rupees(lines.total / sum(lines.rows.map((r) => r.bills))) : "-"} per bill`} />
          <Tile label="Cash share of sales" value={`${cash[cash.length - 1]?.cashShare.toFixed(1)}%`} sub={`returns ${cash[cash.length - 1]?.returnPct.toFixed(1)}% of sales`} />
          <Tile label="Free quantity" value={`${freeNow.pct.toFixed(1)}%`} sub={`last year ${freeLast.pct.toFixed(1)}%`} />
        </div>
        <nav className="mt-4 flex flex-wrap gap-2" aria-label="Reports">
          {REPORTS.map(([id, label], i) => (
            <a key={id} href={`#${id}`} className="rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              {i + 1}. {label}
            </a>
          ))}
        </nav>
        <Note>{stats.note}</Note>
      </Card>

      {/* 1 */}
      <Section id="r1" title="1. Yearly sales" lead={<>Sales have grown from {money(years[0]?.total ?? 0)} in {years[0]?.fy} to {money(biggest?.total ?? 0)} in {biggest?.fy}. {thisYear && thisYear.months < 12 ? `${fy} is only ${thisYear.months} months so far.` : ""}</>}>
        <BarChart labels={years.map((y) => fyShort(y.fy))} series={[{ name: "Total sale", colour: BLUE, values: years.map((y) => y.total) }]} format={money} yFormat={moneyShort} highlightLast={!!thisYear && thisYear.months < 12} />
        <Table head={<><Th>Year</Th><Th right>Total sale</Th><Th right>Growth</Th><Th right>DKT</Th><Th right>JP</Th><Th right>Other lines</Th></>}>
          {years.slice().reverse().map((y) => (
            <tr key={y.fy}>
              <Td strong>{y.fy}{y.months < 12 ? ` (${y.months} mo)` : ""}</Td>
              <Td right>{money(y.total)}</Td>
              <Td right><Delta value={y.growth} /></Td>
              <Td right>{y.dkt ? money(y.dkt) : "-"}</Td>
              <Td right>{y.jp ? money(y.jp) : "-"}</Td>
              <Td right>{y.dkt && y.jp && y.total - y.dkt - y.jp > 1000 ? money(y.total - y.dkt - y.jp) : "-"}</Td>
            </tr>
          ))}
        </Table>
        <Note>Growth compares only the months both years have, so a part year is measured like for like; a year shown with fewer than 12 months has months missing in the sheet (the 2021-22 sheet stops early, and its last months look incomplete). &quot;Other lines&quot; is Morepen, M, AT, OTC and the like. Years before 2019-20 are the owner&apos;s yearly summary, not the monthly sheets, so treat them as rough. The totals include DKT and the M series.</Note>
      </Section>

      {/* 2 */}
      <Section id="r2" title="2. This year against last year, month by month" lead={<>{fy} is {money(ytdCur)} for {lastMonth + 1} months, {signed(change(ytdCur, ytdPrev))} on last year. {below.length ? `${below.length} of ${dataMonths.length} months were below last year: ${below.map((m) => MONTHS[m]).join(", ")}.` : "Every month so far is above last year."}</>}>
        <LineChart
          labels={[...MONTHS]}
          series={[
            { name: fy, colour: ORANGE, values: cmp.rows.map((r) => r.cur) },
            { name: last, colour: BLUE, values: cmp.rows.map((r) => r.prev) },
            { name: prevFy(last), colour: GREY, values: cmp.rows.map((r) => r.prev2), dashed: true },
          ]}
          format={money}
          yFormat={moneyShort}
        />
        <Table head={<><Th>Month</Th><Th right>{fy}</Th><Th right>{last}</Th><Th right>Difference</Th><Th right>Change</Th></>}>
          {cmp.rows.filter((r) => r.cur != null).map((r) => (
            <tr key={r.m}>
              <Td strong>{MONTHS[r.m]}</Td>
              <Td right>{money(r.cur ?? 0)}</Td>
              <Td right>{r.prev != null ? money(r.prev) : "-"}</Td>
              <Td right>{r.prev != null ? moneyDelta((r.cur ?? 0) - r.prev) : "-"}</Td>
              <Td right><Delta value={r.prev ? change(r.cur ?? 0, r.prev) : null} /></Td>
            </tr>
          ))}
          <tr className="bg-slate-50">
            <Td strong>Total so far</Td>
            <Td right strong>{money(ytdCur)}</Td>
            <Td right strong>{money(ytdPrev)}</Td>
            <Td right strong>{moneyDelta(ytdCur - ytdPrev)}</Td>
            <Td right><Delta value={change(ytdCur, ytdPrev)} /></Td>
          </tr>
        </Table>
      </Section>

      {/* 3 */}
      <Section id="r3" title="3. Sales by business line" lead={<>{lines.rows[0] ? `${seriesLabel(lines.rows[0].series)} is ${lines.rows[0].share.toFixed(0)}% of ${fy} sales so far.` : ""} Lines are the bill series: the bill number prefix shows which business a bill belongs to.</>}>
        <StackedBars labels={lineChart.labels} parts={lineChart.parts} format={money} yFormat={moneyShort} />
        <Table head={<><Th>Business line</Th><Th right>{fyShort(fy)} so far</Th><Th right>Share</Th><Th right>Last year same months</Th><Th right>Change</Th><Th right>Bills</Th><Th right>Per bill</Th><Th right>Items per bill</Th></>}>
          {lines.rows.map((r) => (
            <tr key={r.series}>
              <Td strong>{seriesLabel(r.series)}</Td>
              <Td right>{money(r.cur)}</Td>
              <Td right><ShareBar pct={r.share} /> <span className="ml-1 text-xs">{r.share.toFixed(0)}%</span></Td>
              <Td right>{r.prev !== 0 ? money(r.prev) : <span className="text-slate-400">{r.cur > 100_000 ? "new line" : "-"}</span>}</Td>
              <Td right><Delta value={r.prev > 0 ? change(r.cur, r.prev) : null} /></Td>
              <Td right>{r.bills.toLocaleString("en-IN")}</Td>
              <Td right>{r.bills ? rupees(r.cur / r.bills) : "-"}</Td>
              <Td right>{r.bills && r.items ? (r.items / r.bills).toFixed(1) : "-"}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          JP, AT, HLL and OTC together: {money(lines.together.cur)} against {money(lines.together.prev)} last year ({signed(change(lines.together.cur, lines.together.prev))}). AT, HLL and OTC are newer bill series, so part of JP&apos;s change is only a move between series.
        </p>
        <Note>Credit notes and returns sit in their own row and reduce the total. The Z series is nil-value bills (samples and schemes).</Note>
      </Section>

      {/* 4 */}
      <Section id="r4" title="4. Cash sales, credit sales and returns" lead={<>Cash is {cash[cash.length - 1]?.cashShare.toFixed(1)}% of sales in {fy} (was {cash[cash.length - 2]?.cashShare.toFixed(1)}% in {last}). Returns are {cash[cash.length - 1]?.returnPct.toFixed(1)}% of sales (was {cash[cash.length - 2]?.returnPct.toFixed(1)}%).</>}>
        <LineChart
          labels={[...MONTHS]}
          series={[
            { name: `Returns % ${fy}`, colour: ORANGE, values: returnsMonthly(stats, fy) },
            { name: `Returns % ${last}`, colour: BLUE, values: returnsMonthly(stats, last) },
          ]}
          format={(n) => `${n.toFixed(2)}%`}
          yFormat={(n) => `${n.toFixed(1)}%`}
          height={180}
        />
        <Table head={<><Th>Year</Th><Th right>Cash sales</Th><Th right>Credit sales</Th><Th right>Cash share</Th><Th right>Returns</Th><Th right>Returns % of sales</Th></>}>
          {cash.slice().reverse().map((c) => (
            <tr key={c.fy}>
              <Td strong>{c.fy}{c.months < 12 ? ` (${c.months} mo)` : ""}</Td>
              <Td right>{money(c.cash)}</Td>
              <Td right>{money(c.credit)}</Td>
              <Td right>{c.cashShare.toFixed(1)}%</Td>
              <Td right>{money(c.returns)}</Td>
              <Td right>{c.returnPct.toFixed(2)}%</Td>
            </tr>
          ))}
        </Table>
        <More label="Cash share by month">
          <LineChart labels={[...MONTHS]} series={[{ name: fy, colour: ORANGE, values: cashMonthly(stats, fy) }, { name: last, colour: BLUE, values: cashMonthly(stats, last) }]} format={(n) => `${n.toFixed(1)}%`} yFormat={(n) => `${n.toFixed(0)}%`} height={180} />
        </More>
      </Section>

      {/* 5 */}
      <Section id="r5" title="5. Route-wise sales" lead={<>{routes.months.length} months of {fy} ({MONTHS[routes.months[0]]} to {MONTHS[routes.months[routes.months.length - 1]]}) against the same months last year. {falling[0] ? `Biggest fall: ${falling[0].name} (${moneyDelta(falling[0].cur - falling[0].prev)}). ` : ""}{rising[0] ? `Biggest rise: ${rising[0].name} (${moneyDelta(rising[0].cur - rising[0].prev)}).` : ""}</>}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-red-50 p-3">
            <p className="mb-1 text-sm font-bold text-red-800">Routes falling (weakest first)</p>
            {falling.length === 0 ? <p className="text-sm text-slate-500">None.</p> : falling.map((r) => (
              <p key={r.name} className="flex justify-between text-sm text-slate-800"><span>{r.name}</span><span className="tabular-nums">{moneyDelta(r.cur - r.prev)} <Delta value={change(r.cur, r.prev)} digits={0} /></span></p>
            ))}
          </div>
          <div className="rounded-xl bg-green-50 p-3">
            <p className="mb-1 text-sm font-bold text-green-800">Routes growing</p>
            {rising.length === 0 ? <p className="text-sm text-slate-500">None.</p> : rising.map((r) => (
              <p key={r.name} className="flex justify-between text-sm text-slate-800"><span>{r.name}</span><span className="tabular-nums">{moneyDelta(r.cur - r.prev)} <Delta value={change(r.cur, r.prev)} digits={0} /></span></p>
            ))}
          </div>
        </div>
        <div className="mt-4">
          <Table head={<><Th>Route</Th><Th right>{fyShort(fy)} so far</Th><Th right>Last year</Th><Th right>Change</Th><Th right>Last 3 months</Th><Th>Since Apr {Number(last.slice(0, 4)) % 100}</Th></>}>
            {routes.rows.map((r) => (
              <tr key={r.name}>
                <Td strong>{r.name}{r.isLine ? <span className="ml-1 text-xs font-normal text-slate-400">(line)</span> : null}</Td>
                <Td right>{money(r.cur)}</Td>
                <Td right>{money(r.prev)}</Td>
                <Td right><Delta value={r.prev ? change(r.cur, r.prev) : null} /></Td>
                <Td right><Delta value={r.last3prev ? change(r.last3, r.last3prev) : null} /></Td>
                <Td><Sparkline values={r.spark} mark={Math.min(sparkMark, r.spark.length - 1)} colour={r.cur >= r.prev ? "#0b7a4b" : "#d63a2f"} /></Td>
              </tr>
            ))}
          </Table>
        </div>
        <Note>Route reports cover about {routes.total && stats.series ? Math.round((routes.total / sum(dataMonths.filter((m) => routes.months.includes(m)).map((m) => cmp.rows[m].cur))) * 100) : 0}% of total sales for these months; the rest is not split by route. Lines such as DKT, MOREPEN and OTC are business lines kept in the route report; they are left out of the falling and growing lists.</Note>
      </Section>

      {/* 6 */}
      <Section id="r6" title="6. Top parties" lead={<>The party list in the workbook has {parties.length} parties adding to {money(partyTotal)}. The top 10 are {((top10 / partyTotal) * 100).toFixed(0)}% of it and the top 50 are {((top50 / partyTotal) * 100).toFixed(0)}%. The file does not say which period this list is for.</>}>
        <Table head={<><Th>#</Th><Th>Party</Th><Th right>Amount</Th><Th right>Share of list</Th></>}>
          {parties.slice(0, 25).map((p, i) => (
            <tr key={p.code + p.name}>
              <Td>{i + 1}</Td>
              <Td strong>{p.name} <span className="text-xs font-normal text-slate-400">{p.code || ""}</span></Td>
              <Td right>{rupees(p.amount)}</Td>
              <Td right><ShareBar pct={(p.amount / (parties[0]?.amount || 1)) * 100} /> <span className="ml-1 text-xs">{((p.amount / partyTotal) * 100).toFixed(1)}%</span></Td>
            </tr>
          ))}
        </Table>
        <More label={`Parties of ${stats.routeParties.map((r) => r.route).join(", ")} in 2024-25`}>
          {stats.routeParties.map((r) => (
            <div key={r.route} className="mb-4">
              <p className="mb-1 text-sm font-bold text-slate-900">{r.route} · {money(r.amount)} · {r.parties.length} parties</p>
              <Table head={<><Th>Party</Th><Th right>Amount</Th><Th right>Free qty</Th></>}>
                {r.parties.slice().sort((a, b) => b.amount - a.amount).slice(0, 10).map((p) => (
                  <tr key={p.code}><Td strong>{p.name}</Td><Td right>{rupees(p.amount)}</Td><Td right>{p.free}</Td></tr>
                ))}
              </Table>
            </div>
          ))}
        </More>
      </Section>

      {/* 7 */}
      <Section id="r7" title="7. Gross profit by party" lead={<>Only 2016-17 to 2018-19 have party-wise profit in the workbook. The listed parties earned about {gp[gp.length - 1].gpPct.toFixed(1)}% gross profit in {gp[gp.length - 1].fy}. Older years, so use it to compare parties, not to judge today&apos;s margin.</>}>
        <Table head={<><Th>Year</Th><Th right>Parties listed</Th><Th right>Sale</Th><Th right>Gross profit</Th><Th right>GP %</Th><Th right>Discount given</Th></>}>
          {gp.map((g) => (
            <tr key={g.fy}><Td strong>{g.fy}</Td><Td right>{g.parties}</Td><Td right>{money(g.bill)}</Td><Td right>{money(g.gp)}</Td><Td right>{g.gpPct.toFixed(1)}%</Td><Td right>{money(g.disc)}</Td></tr>
          ))}
        </Table>
        <More label={`Biggest profit earners, ${gpLast.fy}`}>
          <Table head={<><Th>Party</Th><Th>City</Th><Th right>Sale</Th><Th right>Gross profit</Th><Th right>GP %</Th></>}>
            {gpBest.map((p) => (
              <tr key={p.code}><Td strong>{p.name}</Td><Td>{p.city}</Td><Td right>{rupees(p.bill)}</Td><Td right>{rupees(p.gp)}</Td><Td right>{((p.gp / p.bill) * 100).toFixed(1)}%</Td></tr>
            ))}
          </Table>
        </More>
        <More label={`Lowest margin among parties over ₹1 lakh, ${gpLast.fy}`}>
          <Table head={<><Th>Party</Th><Th>City</Th><Th right>Sale</Th><Th right>Gross profit</Th><Th right>GP %</Th></>}>
            {gpThin.map((p) => (
              <tr key={p.code}><Td strong>{p.name}</Td><Td>{p.city}</Td><Td right>{rupees(p.bill)}</Td><Td right>{rupees(p.gp)}</Td><Td right>{p.pct.toFixed(1)}%</Td></tr>
            ))}
          </Table>
        </More>
        <More label={`Profit by city, ${gpLast.fy}`}>
          <Table head={<><Th>City</Th><Th right>Parties</Th><Th right>Sale</Th><Th right>Gross profit</Th><Th right>GP %</Th></>}>
            {gpCities.map((c) => (
              <tr key={c.city}><Td strong>{c.city}</Td><Td right>{c.n}</Td><Td right>{money(c.bill)}</Td><Td right>{money(c.gp)}</Td><Td right>{c.pct.toFixed(1)}%</Td></tr>
            ))}
          </Table>
        </More>
      </Section>

      {/* 8 */}
      <Section id="r8" title={`8. Company-wise sales, ${cos.fy}`} lead={<>{cos.rows[0]?.name} is {cos.rows[0]?.share.toFixed(0)}% of the {money(cos.total)} sold in {cos.fy}, then {cos.rows[1]?.name} ({cos.rows[1]?.share.toFixed(0)}%) and {cos.rows[2]?.name} ({cos.rows[2]?.share.toFixed(0)}%). The top 10 companies are {((sum(cos.rows.slice(0, 10).map((r) => r.amount)) / cos.total) * 100).toFixed(0)}% of sales.</>}>
        <Table head={<><Th>Company</Th><Th right>Sale</Th><Th right>Share</Th><Th right>Free qty %</Th><Th right>2023-24</Th><Th>Month by month</Th></>}>
          {cos.rows.slice(0, 25).map((r) => (
            <tr key={r.name}>
              <Td strong>{r.name}</Td>
              <Td right>{money(r.amount)}</Td>
              <Td right><ShareBar pct={(r.amount / (cos.rows[0]?.amount || 1)) * 100} /> <span className="ml-1 text-xs">{r.share.toFixed(1)}%</span></Td>
              <Td right>{r.freePct.toFixed(1)}%</Td>
              <Td right>{r.before != null ? money(r.before) : "-"}</Td>
              <Td><Sparkline values={r.months} /></Td>
            </tr>
          ))}
        </Table>
        {cos.rows.length > 25 && (
          <More label={`All other companies (${cos.rows.length - 25})`}>
            <Table head={<><Th>Company</Th><Th right>Sale</Th><Th right>Share</Th></>}>
              {cos.rows.slice(25).map((r) => (
                <tr key={r.name}><Td strong>{r.name}</Td><Td right>{money(r.amount)}</Td><Td right>{r.share.toFixed(2)}%</Td></tr>
              ))}
            </Table>
          </More>
        )}
        <Note>The 2023-24 column is shown only where the company has the same name in both years; the names changed for some (for example the Cipla divisions), so it is blank for those. The 2024-25 sheet has no company split.</Note>
      </Section>

      {/* 9 */}
      <Section id="r9" title="9. Sale against purchase" lead="Where purchase ran above sale in a month, stock was being built up. Only 2023-24 and 2024-25 have purchase by month.">
        {pur.map((p) => {
          const withBoth = p.months.filter((m) => m.sale != null && m.purchase != null);
          const saleSum = sum(withBoth.map((m) => m.sale)), purSum = sum(withBoth.map((m) => m.purchase));
          return (
            <div key={p.fy} className="mb-6">
              <h3 className="mb-1 font-bold text-slate-900">{p.fy}: sale {money(saleSum)}, purchase {money(purSum)} ({purSum > saleSum ? "bought " : "sold "}{money(Math.abs(saleSum - purSum))} {purSum > saleSum ? "more than sold" : "more than bought"})</h3>
              <BarChart labels={[...MONTHS]} series={[{ name: "Sale", colour: BLUE, values: p.months.map((m) => m.sale) }, { name: "Purchase", colour: ORANGE, values: p.months.map((m) => m.purchase) }]} format={money} yFormat={moneyShort} height={200} />
              <More label={`${p.fy} month by month`}>
                <Table head={<><Th>Month</Th><Th right>Sale</Th><Th right>Purchase</Th><Th right>Sale minus purchase</Th></>}>
                  {p.months.filter((m) => m.sale != null).map((m) => (
                    <tr key={m.m}><Td strong>{MONTHS[m.m]}</Td><Td right>{money(m.sale ?? 0)}</Td><Td right>{m.purchase != null ? money(m.purchase) : "-"}</Td><Td right>{m.purchase != null ? <span className={(m.sale ?? 0) - m.purchase < 0 ? "text-red-600" : "text-green-700"}>{money((m.sale ?? 0) - m.purchase)}</span> : "-"}</Td></tr>
                  ))}
                </Table>
              </More>
            </div>
          );
        })}
      </Section>

      {/* 10 */}
      <Section id="r10" title="10. Money position" lead={<>Money owed by parties is {money(owed.outstanding)} in the app today. {mm ? `In ${mm.fy} the owner's sheet shows debtors of ${money(mm.rows[mm.rows.length - 1]?.debtors ?? 0)} in ${MONTHS[mm.rows[mm.rows.length - 1]?.m ?? 0]} and creditors of ${money(mm.rows[mm.rows.length - 1]?.creditors ?? 0)}.` : ""}</>}>
        {mm && (
          <>
            <LineChart
              labels={mm.rows.map((r) => MONTHS[r.m])}
              series={[
                { name: "Debtors (owed to us)", colour: ORANGE, values: mm.rows.map((r) => r.debtors ?? null) },
                { name: "Creditors (we owe)", colour: BLUE, values: mm.rows.map((r) => r.creditors ?? null) },
                { name: "Closing stock", colour: GREY, values: mm.rows.map((r) => r.closing ?? null), dashed: true },
              ]}
              format={money}
              yFormat={moneyShort}
              height={200}
            />
            <Table head={<><Th>Month ({mm.fy})</Th><Th right>Debtors</Th><Th right>Creditors</Th><Th right>Closing stock</Th><Th right>Debtors in days of sale</Th></>}>
              {mm.rows.map((r) => {
                const sale = mm.rows.length ? (stats.years.find((y) => y.fy === mm.fy)?.months.find((x) => x.m === r.m)?.total ?? 0) : 0;
                return (
                  <tr key={r.m}><Td strong>{MONTHS[r.m]}</Td><Td right>{r.debtors ? money(r.debtors) : "-"}</Td><Td right>{r.creditors ? money(r.creditors) : "-"}</Td><Td right>{r.closing ? money(r.closing) : "-"}</Td><Td right>{r.debtors && sale ? `${Math.round((r.debtors / sale) * 30)} days` : "-"}</Td></tr>
                );
              })}
            </Table>
          </>
        )}
        <h3 className="mt-5 mb-1 font-bold text-slate-900">Year by year (owner&apos;s yearly summary, in lakh)</h3>
        <Table head={<><Th>Year</Th><Th right>Sale</Th><Th right>Debtors</Th><Th right>Debtors in days of sale</Th><Th right>Creditors</Th><Th right>Stock</Th><Th right>Bank</Th><Th right>Total assets</Th></>}>
          {ratio.slice().reverse().map((r) => (
            <tr key={r.fy}><Td strong>{r.fy}</Td><Td right>{r.sale}</Td><Td right>{r.debtors}</Td><Td right>{r.debtors && r.sale ? Math.round((r.debtors / r.sale) * 365) : "-"}</Td><Td right>{r.creditors ?? "-"}</Td><Td right>{r.inventory ?? "-"}</Td><Td right>{r.bank ?? "-"}</Td><Td right>{r.totalAsset ?? "-"}</Td></tr>
          ))}
        </Table>
        <Note>Debtors in days of sale is money owed divided by sales, times the days in the period. The yearly summary is typed by the owner and its sale figure does not always match the monthly sheets, so use it for the direction, not the exact number.</Note>
      </Section>

      {/* 11 */}
      <Section id="r11" title="11. Free quantity given (schemes)" lead={<>In {fy} {freeNow.pct.toFixed(1)}% of the quantity sold went out free ({Math.round(freeNow.free).toLocaleString("en-IN")} free on {Math.round(freeNow.qty).toLocaleString("en-IN")} sold), against {freeLast.pct.toFixed(1)}% in {last}.</>}>
        <LineChart
          labels={[...MONTHS]}
          series={[
            { name: fy, colour: ORANGE, values: freeByMonth(stats, fy) },
            { name: last, colour: BLUE, values: freeByMonth(stats, last) },
            { name: prevFy(last), colour: GREY, values: freeByMonth(stats, prevFy(last)), dashed: true },
          ]}
          format={(n) => `${n.toFixed(1)}%`}
          yFormat={(n) => `${n.toFixed(0)}%`}
          height={200}
        />
        <h3 className="mt-4 mb-1 font-bold text-slate-900">Companies with the most free quantity, {cos.fy} (sale over ₹5 lakh)</h3>
        <Table head={<><Th>Company</Th><Th right>Sale</Th><Th right>Quantity</Th><Th right>Free</Th><Th right>Free %</Th></>}>
          {freeCos.map((r) => (
            <tr key={r.name}><Td strong>{r.name}</Td><Td right>{money(r.amount)}</Td><Td right>{Math.round(r.qty).toLocaleString("en-IN")}</Td><Td right>{Math.round(r.free).toLocaleString("en-IN")}</Td><Td right>{r.freePct.toFixed(1)}%</Td></tr>
          ))}
        </Table>
        <Note>Free quantity is counted in units, not rupees, so it shows how generous the schemes are but not what they cost. Quantities are from the route reports.</Note>
      </Section>
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="text-xl font-bold text-slate-900 tabular-nums">{value}</p>
      <p className="text-xs text-slate-500">{sub}</p>
    </div>
  );
}
