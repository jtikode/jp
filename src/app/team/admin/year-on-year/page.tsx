import Link from "next/link";
import { requireRole } from "@/lib/permissions";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { Card } from "@/components/ui/Card";
import { FileImportForm } from "@/components/admin/FileImportForm";
import { uploadItemWiseSale } from "@/actions/yoyActions";
import { MONTHS, loadSalesStats } from "@/lib/salesStats";
import { change, money, monthCompare, routeRows, signed } from "@/lib/salesReports";
import { compareCompanies, compareItems, loadYoy, monthsIn, sameDates, type Compared } from "@/lib/yoy";
import { itemKey } from "@/lib/yoyParse";

const VIEWS = [
  { key: "companies", label: "Companies" },
  { key: "items", label: "Items" },
  { key: "routes", label: "Routes" },
  { key: "omee", label: "Omee by shop" },
] as const;

const LIMIT = 100;

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const qty = (n: number) => (Math.abs(n) >= 10 ? Math.round(n).toLocaleString("en-IN") : n.toFixed(1));

function Change({ from, to }: { from: number; to: number }) {
  const p = change(to, from);
  if (p == null) return <span className="text-slate-400">new</span>;
  const tone = p > 0.05 ? "text-green-700" : p < -0.05 ? "text-red-600" : "text-slate-500";
  return <span className={`font-semibold ${tone}`}>{signed(p, 0)}</span>;
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  if (rows.length === 0) return <p className="text-sm text-slate-500">Nothing to show.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead className="border-b border-slate-200">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`px-2 py-2 text-xs font-semibold tracking-wide text-slate-500 uppercase ${i ? "text-right" : ""}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, k) => (
            <tr key={k}>
              {r.map((c, i) => (
                <td key={i} className={`px-2 py-2 ${i ? "text-right tabular-nums text-slate-700" : "font-semibold text-slate-900"}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Block({ title, lead, children }: { title: string; lead?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      {lead && <p className="mt-1 text-sm text-slate-600">{lead}</p>}
      <div className="mt-3">{children}</div>
    </Card>
  );
}

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

const itemRows = (list: Compared[]) =>
  list.map((i) => [
    <span key="n">{i.name}<span className="block text-xs font-normal text-slate-500">{i.company}</span></span>,
    `${money(i.last)} (${qty(i.lastQty)})`,
    `${money(i.cur)} (${qty(i.curQty)})`,
    money(i.cur - i.last),
    <Change key="c" from={i.last} to={i.cur} />,
  ]);

const ITEM_HEAD = ["Item", "Last year / month (qty)", "This year / month (qty)", "Difference", "Change"];

export default async function YearOnYearPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const session = await requireRole(["ADMIN"]);
  const params = await searchParams;
  const view = VIEWS.find((v) => v.key === params.view)?.key ?? "companies";
  const q = (params.q ?? "").trim();
  const [yoy, stats] = await Promise.all([loadYoy(session.orgId), loadSalesStats(session.orgId)]);
  const { last, current, omee } = yoy;

  const items = last && current ? compareItems(last, current) : [];
  const lastTotal = items.reduce((s, i) => s + i.last, 0);
  const curTotal = items.reduce((s, i) => s + i.cur, 0);
  const stopped = items.filter((i) => i.lastQty > 0 && i.curQty <= 0);
  const stoppedValue = stopped.reduce((s, i) => s + i.last, 0);

  // Bill totals from the owner's sales sheets, for the months both years have.
  const months = stats ? monthCompare(stats).rows.filter((r) => r.cur && r.prev) : [];
  const same = {
    cur: months.reduce((s, r) => s + (r.cur ?? 0), 0),
    prev: months.reduce((s, r) => s + (r.prev ?? 0), 0),
    from: months[0]?.m,
    to: months[months.length - 1]?.m,
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Year on year</h1>
        <p className="text-sm text-slate-500">Where this year is behind last year.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {months.length > 0 && (
          <Tile
            label={`Total sale, ${MONTHS[same.from]} to ${MONTHS[same.to]}`}
            value={<>{money(same.cur)} <span className="text-sm"><Change from={same.prev} to={same.cur} /></span></>}
            sub={`last year same months ${money(same.prev)}`}
          />
        )}
        {items.length > 0 && (
          <>
            <Tile
              label="Item sales per month"
              value={<>{money(curTotal)} <span className="text-sm"><Change from={lastTotal} to={curTotal} /></span></>}
              sub={`last year ${money(lastTotal)}, before GST`}
            />
            <Tile label="Items not sold this year" value={stopped.length.toLocaleString("en-IN")} sub={`they sold ${money(stoppedValue)} a month`} />
            <Tile label="Items selling less" value={items.filter((i) => i.cur > 0 && i.cur < i.last).length.toLocaleString("en-IN")} sub={`of ${items.filter((i) => i.cur > 0 && i.last > 0).length.toLocaleString("en-IN")} sold in both years`} />
          </>
        )}
      </div>

      {last && current && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Item reports: last year {day(last.from)} to {day(last.to)}, this year {day(current.from)} to {day(current.to)}
          {current.assumed || last.assumed ? " (dates worked out from the totals, the file does not state them)" : ""}.{" "}
          {sameDates(last, current)
            ? "Same dates, so this is a like-for-like comparison."
            : "The periods differ, so items and companies are compared as averages per month. Seasonal items can look off; upload both reports for the same dates below for an exact comparison."}
        </p>
      )}

      <nav className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1" aria-label="Compare by">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={`/team/admin/year-on-year?view=${v.key}`}
            scroll={false}
            aria-current={view === v.key ? "page" : undefined}
            className={
              view === v.key
                ? "flex-1 whitespace-nowrap rounded-lg bg-white px-4 py-2 text-center text-sm font-semibold text-slate-900 shadow-sm"
                : "flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-center text-sm font-semibold text-slate-500 hover:text-slate-800"
            }
          >
            {v.label}
          </Link>
        ))}
      </nav>

      {(view === "companies" || view === "items") && !(last && current) && (
        <Card>
          <p className="text-sm text-slate-500">Upload an item wise sale report for last year and for this year to see this.</p>
        </Card>
      )}

      {view === "companies" && items.length > 0 && <Companies items={items} />}
      {view === "items" && items.length > 0 && <Items items={items} q={q} />}
      {view === "routes" && <Routes stats={stats} />}
      {view === "omee" && <Omee orgId={session.orgId} omee={omee} />}

      <Block title="Update the figures" lead="Upload MARG's Item Wise Sale Analysis (Excel). The report's PERIOD line decides whether it is last year or this year.">
        <FileImportForm action={uploadItemWiseSale} buttonLabel="Upload report" itemLabel="items" accept=".xlsx,.xls" />
      </Block>
    </div>
  );
}

function Companies({ items }: { items: Compared[] }) {
  const rows = compareCompanies(items).sort((a, b) => a.cur - a.last - (b.cur - b.last));
  const table = (list: typeof rows) =>
    list.map((c) => [
      c.name,
      money(c.last),
      money(c.cur),
      money(c.cur - c.last),
      <Change key="c" from={c.last} to={c.cur} />,
      c.stopped ? `${c.stopped} (${money(c.stoppedValue)})` : "-",
    ]);
  const head = ["Company", "Last year / month", "This year / month", "Difference", "Change", "Items not sold now"];
  const behind = rows.filter((c) => c.cur < c.last);
  return (
    <>
      <Block title="Companies behind last year" lead={`${behind.length} companies, biggest shortfall first.`}>
        <Table head={head} rows={table(behind)} />
      </Block>
      <Block title="Companies ahead">
        <Table head={head} rows={table(rows.filter((c) => c.cur >= c.last).reverse())} />
      </Block>
    </>
  );
}

function Items({ items, q }: { items: Compared[]; q: string }) {
  const search = (
    <form className="flex gap-2" action="/team/admin/year-on-year">
      <input type="hidden" name="view" value="items" />
      <input name="q" defaultValue={q} placeholder="Search item or company" className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm" />
      <button type="submit" className="min-h-11 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white">Search</button>
    </form>
  );
  if (q) {
    const key = itemKey(q);
    const found = items.filter((i) => itemKey(`${i.name} ${i.company}`).includes(key)).sort((a, b) => b.last + b.cur - a.last - a.cur);
    return (
      <>
        {search}
        <Block title={`Matching "${q}"`} lead={`${found.length} items${found.length > LIMIT ? `, the ${LIMIT} biggest shown` : ""}.`}>
          <Table head={ITEM_HEAD} rows={itemRows(found.slice(0, LIMIT))} />
        </Block>
      </>
    );
  }
  const fell = items.filter((i) => i.curQty > 0 && i.cur < i.last).sort((a, b) => a.cur - a.last - (b.cur - b.last));
  const gone = items.filter((i) => i.lastQty > 0 && i.curQty <= 0).sort((a, b) => b.last - a.last);
  const fresh = items.filter((i) => i.lastQty <= 0 && i.curQty > 0).sort((a, b) => b.cur - a.cur);
  return (
    <>
      {search}
      <Block title="Selling less than last year" lead={`${fell.length} items, the ${Math.min(LIMIT, fell.length)} biggest falls shown.`}>
        <Table head={ITEM_HEAD} rows={itemRows(fell.slice(0, LIMIT))} />
      </Block>
      <Block title="Sold last year, not sold this year" lead={`${gone.length} items, the ${Math.min(LIMIT, gone.length)} biggest shown. Check stock and whether the item was renamed.`}>
        <Table head={ITEM_HEAD} rows={itemRows(gone.slice(0, LIMIT))} />
      </Block>
      <Block title="New this year" lead={`${fresh.length} items, the ${Math.min(40, fresh.length)} biggest shown.`}>
        <Table head={ITEM_HEAD} rows={itemRows(fresh.slice(0, 40))} />
      </Block>
    </>
  );
}

function Routes({ stats }: { stats: Awaited<ReturnType<typeof loadSalesStats>> }) {
  const data = stats ? routeRows(stats) : null;
  if (!data || data.months.length === 0) return <Card><p className="text-sm text-slate-500">Route figures have not been loaded yet.</p></Card>;
  const rows = data.rows.filter((r) => !r.isLine && (r.cur || r.prev)).sort((a, b) => a.cur - a.prev - (b.cur - b.prev));
  const behind = rows.filter((r) => r.cur < r.prev).length;
  return (
    <Block
      title={`Routes, ${MONTHS[data.months[0]]} to ${MONTHS[data.months[data.months.length - 1]]}`}
      lead={`The same months of both years. ${behind} of ${rows.length} routes are behind; biggest shortfall first.`}
    >
      <Table
        head={["Route", "Last year", "This year", "Difference", "Change"]}
        rows={rows.map((r) => [r.name, money(r.prev), money(r.cur), money(r.cur - r.prev), <Change key="c" from={r.prev} to={r.cur} />])}
      />
    </Block>
  );
}

async function Omee({ orgId, omee }: { orgId: string; omee: Awaited<ReturnType<typeof loadYoy>>["omee"] }) {
  if (!omee) return <Card><p className="text-sm text-slate-500">The Omee figures have not been loaded.</p></Card>;
  const stores = await getOrgScopedDb(orgId).store.findMany({
    where: { externalCode: { in: omee.shops.flatMap((s) => (s.code ? [s.code] : [])) } },
    select: { externalCode: true, route: { select: { name: true } } },
  });
  const routeOf = new Map(stores.map((s) => [s.externalCode, s.route?.name ?? "-"]));
  const lm = monthsIn({ from: omee.lastFrom, to: omee.lastTo });
  const cm = monthsIn({ from: omee.curFrom, to: omee.curTo });
  const shops = omee.shops.map((s) => ({ ...s, route: (s.code && routeOf.get(s.code)) || "-", last: s.lastQty / lm, cur: s.curQty / cm }));
  const gone = shops.filter((s) => s.lastQty > 0 && s.curQty <= 0).sort((a, b) => b.lastQty - a.lastQty);
  const less = shops.filter((s) => s.curQty > 0 && s.cur < s.last * 0.7).sort((a, b) => a.cur - a.last - (b.cur - b.last));
  return (
    <>
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        Omee capsules only. The last year register covers {day(omee.lastFrom)} to {day(omee.lastTo)}; this year is {day(omee.curFrom)} to {day(omee.curTo)}.
      </p>
      <Block title={`Stopped buying Omee (${gone.length} shops)`} lead="Bought then, nothing this year. Shops are matched by name, so check before calling.">
        <Table head={["Shop", "Route", "Bought then (qty)", "This year (qty)"]} rows={gone.map((s) => [s.name, s.route, qty(s.lastQty), "0"])} />
      </Block>
      <Block title={`Buying much less (${less.length} shops)`} lead="Under 70% of the earlier monthly rate. The earlier window is short, so treat small numbers with care.">
        <Table head={["Shop", "Route", "Then / month", "Now / month"]} rows={less.map((s) => [s.name, s.route, qty(s.last), qty(s.cur)])} />
      </Block>
    </>
  );
}
