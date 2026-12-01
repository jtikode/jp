import Link from "next/link";
import type { loadStoreOperations } from "@/lib/storeOps";
import { EXPIRY_WINDOW_DAYS, LOW_STOCK_UNITS } from "@/lib/storeOps";
import { formatDayKey } from "@/lib/followUp";
import { ExportExcelButton } from "@/components/ui/ExportExcelButton";

type Ops = Awaited<ReturnType<typeof loadStoreOperations>>;

const panel = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

const monthYear = (d: Date) => d.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

// The three uploads the business runs on; the others are occasional.
const REGULAR_UPLOADS = ["OUTSTANDING", "PRODUCTS", "STORE_MASTER"];
const UPLOAD_NAMES: Record<string, string> = {
  OUTSTANDING: "Outstanding",
  PRODUCTS: "Stock and rates",
  STORE_MASTER: "Party list",
  STOCK_AND_EXPIRY: "Stock and expiry",
  STOCK_ITEMS: "Stock sheet items",
  PURCHASE_HISTORY: "Purchase history",
  COMPANY_SALES: "Company sales",
  FAST_ORDER_ITEMS: "Fast order items",
  TELECALLER_PARTY_LIST: "Telecaller party list",
};
const TASK_NAMES: Record<string, string> = { PENDING: "Pending", AWAITING_APPROVAL: "Waiting for approval", APPROVED: "Approved", REJECTED: "Rejected" };

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className={panel}>
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1 break-words text-2xl font-extrabold tabular-nums text-slate-900">{value}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );
}

function ExpiryTable({ rows }: { rows: Ops["expiry"]["soon"] }) {
  return (
    <div className="mt-2 max-h-72 overflow-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="py-1.5 pr-3">Item</th>
            <th className="hidden py-1.5 pr-3 sm:table-cell">Company</th>
            <th className="py-1.5 pr-3 text-right">Stock</th>
            <th className="py-1.5">Expiry</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id} className="border-b border-slate-100">
              <td className="py-1.5 pr-3 font-medium text-slate-900">
                {p.name}
                {p.company && <span className="block text-xs font-normal text-slate-500 sm:hidden">{p.company}</span>}
              </td>
              <td className="hidden py-1.5 pr-3 text-slate-600 sm:table-cell">{p.company ?? "—"}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{p.stock}</td>
              <td className="py-1.5 text-slate-600">{monthYear(p.nearestExpiry!)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StoreOperations({ ops }: { ops: Ops }) {
  const { orders, stock, expiry, uploads, tasks, usage } = ops;
  const maxDaily = Math.max(1, ...orders.daily.map((d) => d.count));
  const expiryRows = [...expiry.expired, ...expiry.soon];
  const sortedUploads = [...uploads].sort(
    (a, b) => Number(!REGULAR_UPLOADS.includes(a.importType)) - Number(!REGULAR_UPLOADS.includes(b.importType)) || a.daysAgo - b.daysAgo,
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Tile label="App orders today" value={String(orders.today.count)} hint={`${rupees(orders.today.amount)} from ${orders.today.shops} shops`} />
        <Tile label="Last 7 days" value={String(orders.week.count)} hint={`${rupees(orders.week.amount)} from ${orders.week.shops} shops`} />
        <Tile label="Last 30 days" value={String(orders.month.count)} hint={`${rupees(orders.month.amount)} from ${orders.month.shops} shops`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel}>
          <h2 className="text-base font-bold text-slate-900">App orders per day, last 14 days</h2>
          <p className="mb-2 text-xs text-slate-500">Cancelled orders are left out.</p>
          <ul className="space-y-1">
            {orders.daily.map((d) => (
              <li key={d.key} className="flex items-center gap-2 text-xs" title={`${formatDayKey(d.key)}: ${d.count} orders, ${rupees(d.amount)}`}>
                <span className="w-14 shrink-0 text-slate-500">{formatDayKey(d.key).slice(0, 6)}</span>
                <span className="h-3 flex-1">
                  <span className="block h-3 rounded-r bg-blue-600" style={{ width: `${(d.count / maxDaily) * 100}%` }} />
                </span>
                <span className="w-28 shrink-0 text-right tabular-nums text-slate-700">{d.count} · {rupees(d.amount)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={panel}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Latest orders</h2>
            <Link href="/team/admin/orders" className="text-sm font-semibold text-blue-700 hover:underline">All orders</Link>
          </div>
          {orders.stillPending > 0 && (
            <p className="mt-1 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
              {orders.stillPending} of {orders.month.count} orders from the last 30 days are still marked Pending. If many were already sent, the status is not being updated.
            </p>
          )}
          <ul className="mt-2 divide-y divide-slate-100">
            {orders.latest.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-900">#{o.number} {o.store}</span>
                  <span className="text-xs text-slate-500">
                    {o.createdAt.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} · {o.status.toLowerCase()}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{rupees(o.amount)}</span>
              </li>
            ))}
            {orders.latest.length === 0 && <li className="py-4 text-center text-sm text-slate-500">No app orders yet.</li>}
          </ul>
        </section>
      </div>

      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Ordered recently, now short in stock ({stock.shortStock.length})</h2>
            <p className="text-xs text-slate-500">
              Items ordered on the app in the last 30 days that now show {LOW_STOCK_UNITS} units or fewer, most-wanted first. As of the last stock upload.
            </p>
          </div>
          <ExportExcelButton
            filename="short-stock-ordered-items"
            data={stock.shortStock.map((p) => ({ Item: p.name, Company: p.company ?? "", Stock: p.stock, "Qty ordered (30 days)": p.ordered, "Shops ordering": p.shops }))}
          />
        </div>
        <p className="mt-2 text-sm text-slate-700">
          All active products: {stock.activeProducts.toLocaleString("en-IN")} · out of stock {stock.outOfStock.toLocaleString("en-IN")} · 1–{LOW_STOCK_UNITS} units {stock.lowStock.toLocaleString("en-IN")} · no stock figure {stock.noStockFigure.toLocaleString("en-IN")}
        </p>
        <div className="mt-2 max-h-96 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-1.5 pr-3">Item</th>
                <th className="hidden py-1.5 pr-3 sm:table-cell">Company</th>
                <th className="py-1.5 pr-3 text-right">Stock now</th>
                <th className="py-1.5 pr-3 text-right">Qty ordered</th>
                <th className="py-1.5 text-right">Shops</th>
              </tr>
            </thead>
            <tbody>
              {stock.shortStock.map((p) => (
                <tr key={p.id} className="border-b border-slate-100">
                  <td className="py-1.5 pr-3 font-medium text-slate-900">
                    {p.name}
                    {p.company && <span className="block text-xs font-normal text-slate-500 sm:hidden">{p.company}</span>}
                  </td>
                  <td className="hidden py-1.5 pr-3 text-slate-600 sm:table-cell">{p.company ?? "—"}</td>
                  <td className={`py-1.5 pr-3 text-right font-semibold tabular-nums ${p.stock <= 0 ? "text-red-700" : "text-slate-900"}`}>{p.stock <= 0 ? "Out" : p.stock}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{p.ordered}</td>
                  <td className="py-1.5 text-right tabular-nums">{p.shops}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Expiry: items in stock</h2>
            <p className="text-xs text-slate-500">
              {expiry.expired.length} past their recorded expiry, {expiry.soon.length} expiring within {EXPIRY_WINDOW_DAYS} days. These are the nearest-expiry dates saved in the app; check the shelf and MARG, as they may be old.
            </p>
          </div>
          <ExportExcelButton
            filename="expiry-check"
            data={expiryRows.map((p) => ({ Item: p.name, Company: p.company ?? "", Stock: p.stock ?? 0, Expiry: monthYear(p.nearestExpiry!) }))}
          />
        </div>
        {expiryRows.length > 0 ? <ExpiryTable rows={expiryRows} /> : <p className="mt-2 text-sm text-slate-500">Nothing to show.</p>}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className={panel}>
          <h2 className="text-base font-bold text-slate-900">Data uploads</h2>
          <ul className="mt-2 divide-y divide-slate-100">
            {sortedUploads.map((u) => (
              <li key={u.importType} className="py-2 text-sm">
                <span className="flex justify-between gap-2">
                  <span className="font-semibold text-slate-900">{UPLOAD_NAMES[u.importType] ?? u.importType}</span>
                  <span className={u.daysAgo > 7 && REGULAR_UPLOADS.includes(u.importType) ? "font-semibold text-red-700" : "text-slate-600"}>
                    {u.daysAgo === 0 ? "Today" : u.daysAgo === 1 ? "Yesterday" : `${u.daysAgo} days ago`}
                  </span>
                </span>
                <span className="block break-words text-xs text-slate-500">{day(u.createdAt)} · {u.rowCount.toLocaleString("en-IN")} rows · {u.fileName}</span>
              </li>
            ))}
            {uploads.length === 0 && <li className="py-3 text-sm text-slate-500">No uploads yet.</li>}
          </ul>
        </section>

        <section className={panel}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Tasks, last 7 days</h2>
            <Link href="/team/board" className="text-sm font-semibold text-blue-700 hover:underline">Board</Link>
          </div>
          <ul className="mt-2 divide-y divide-slate-100">
            {tasks.map((t) => (
              <li key={t.status} className="flex justify-between py-2 text-sm">
                <span className="text-slate-700">{TASK_NAMES[t.status] ?? t.status}</span>
                <span className="font-semibold tabular-nums text-slate-900">{t.count}</span>
              </li>
            ))}
            {tasks.length === 0 && <li className="py-3 text-sm text-slate-500">No tasks recorded for these days.</li>}
          </ul>
          <p className="mt-2 text-xs text-slate-500">A day&rsquo;s tasks are counted once someone has opened them in the app.</p>
        </section>

        <section className={panel}>
          <h2 className="text-base font-bold text-slate-900">What staff are recording, last 30 days</h2>
          <ul className="mt-2 divide-y divide-slate-100">
            {usage.map((u) => (
              <li key={u.label} className="flex justify-between gap-2 py-2 text-sm">
                <span className="text-slate-700">{u.label}</span>
                <span className="font-semibold tabular-nums text-slate-900">{u.count === 0 ? "Not used" : u.count}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="text-xs text-slate-500">Sales and purchase totals are not shown here: this page only uses app orders, uploaded stock and what staff record.</p>
    </div>
  );
}
