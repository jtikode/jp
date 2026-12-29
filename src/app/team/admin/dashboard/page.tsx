import { Suspense } from "react";
import Link from "next/link";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import {
  getStartOfIstMonthUtc,
  getEndOfIstMonthUtc,
  getStartOfIstDayUtc,
  getEndOfIstDayUtc,
  getStartOfIstWeekUtc,
  getIstDateParts,
} from "@/lib/istTime";
import { Card } from "@/components/ui/Card";
import { FilterBar } from "@/components/admin/FilterBar";
import { RecordsTable } from "@/components/admin/RecordsTable";
import { SalesmanGlanceTable, type SalesmanGlanceRow } from "@/components/admin/SalesmanGlanceTable";
import { getUnifiedRecords } from "@/lib/adminRecords";
import { ExportExcelButton } from "@/components/ui/ExportExcelButton";
import { LoginActivitySections } from "@/components/admin/LoginActivitySections";
import { OrderStatusSelect } from "@/components/admin/OrderStatusSelect";
import { BusinessLineOutstanding } from "@/components/admin/BusinessLineOutstanding";
import { BusinessPicture } from "@/components/admin/BusinessPicture";
import { SeriesLoginStrip } from "@/components/admin/SeriesLoginCheck";
import { SalesReports } from "@/components/admin/SalesReports";
import { storeLabel } from "@/lib/storeLabel";
import { BusinessDashboardSection, type BusinessTab } from "@/components/admin/controlRoom/BusinessDashboardSection";

const RANGES = [
  { key: "day", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
] as const;

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const VIEWS = [
  { key: "daily", label: "Daily" },
  { key: "picture", label: "Business picture" },
  { key: "reports", label: "Sales reports" },
] as const;

type View = (typeof VIEWS)[number]["key"];

// Keeps the business dashboard tab when something lower on the page changes.
function dashboardHref(query: { tab: BusinessTab; view?: View; range?: string }) {
  const search = new URLSearchParams();
  if (query.tab === "operations") search.set("tab", query.tab);
  if (query.view && query.view !== "daily") search.set("view", query.view);
  if (query.range) search.set("range", query.range);
  const text = search.toString();
  return text ? `/team/admin/dashboard?${text}` : "/team/admin/dashboard";
}

function DashboardTabs({ active, tab }: { active: View; tab: BusinessTab }) {
  return (
    <nav className="flex gap-1 rounded-xl bg-slate-100 p-1" aria-label="Dashboard view">
      {VIEWS.map((v) => (
        <Link
          key={v.key}
          href={dashboardHref({ tab, view: v.key })}
          scroll={false}
          aria-current={active === v.key ? "page" : undefined}
          className={
            active === v.key
              ? "flex-1 rounded-lg bg-white px-4 py-2 text-center text-sm font-semibold text-slate-900 shadow-sm"
              : "flex-1 rounded-lg px-4 py-2 text-center text-sm font-semibold text-slate-500 hover:text-slate-800"
          }
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | undefined }>;
}) {
  const session = await requireRole(["ADMIN"]);
  const params = await searchParams;
  const tab: BusinessTab = params.tab === "operations" ? "operations" : "collections";
  const view: View = params.view === "picture" ? "picture" : params.view === "reports" ? "reports" : "daily";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <SeriesLoginStrip orgId={session.orgId} />
      <BusinessDashboardSection
        orgId={session.orgId}
        tab={tab}
        hrefFor={(next) => dashboardHref({ tab: next, view, range: params.range })}
      />

      <div className="space-y-6 border-t-4 border-slate-200 pt-6">
        <DashboardTabs active={view} tab={tab} />
        <Suspense key={view} fallback={<Card><p className="text-sm text-slate-500">Loading the dashboard...</p></Card>}>
          {view === "picture" ? (
            <BusinessPicture orgId={session.orgId} />
          ) : view === "reports" ? (
            <SalesReports orgId={session.orgId} />
          ) : (
            <Daily orgId={session.orgId} params={params} tab={tab} />
          )}
        </Suspense>
      </div>
    </div>
  );
}

async function Daily({
  orgId,
  params,
  tab,
}: {
  orgId: string;
  params: { [key: string]: string | undefined };
  tab: BusinessTab;
}) {
  const db = getOrgScopedDb(orgId);
  const today = new Date();
  const monthStart = getStartOfIstMonthUtc(today);
  const monthEnd = getEndOfIstMonthUtc(today);
  const { year: istYear, month: istMonth } = getIstDateParts(today);

  const range = RANGES.find((r) => r.key === params.range)?.key ?? "day";
  const rangeStart =
    range === "day" ? getStartOfIstDayUtc(today) : range === "week" ? getStartOfIstWeekUtc(today) : monthStart;

  const [routes, employees, records, salesmen, todayAgg, monthAgg, targets, orderTotals, cancelledCount, recentOrders] = await Promise.all([
    db.route.findMany({ orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    getUnifiedRecords(orgId, params),
    db.user.findMany({ where: { role: "SALESMAN", active: true }, orderBy: { name: "asc" } }),
    db.visit.groupBy({
      by: ["userId"],
      where: { visitDate: { gte: getStartOfIstDayUtc(today), lte: getEndOfIstDayUtc(today) } },
      _sum: { orderAmount: true, collectionAmount: true },
    }),
    db.visit.groupBy({
      by: ["userId"],
      where: { visitDate: { gte: monthStart, lte: monthEnd } },
      _sum: { orderAmount: true, collectionAmount: true },
    }),
    db.target.findMany({
      where: { periodMonth: istMonth + 1, periodYear: istYear },
    }),
    // Orders received through the shop app (retailer-placed and staff-booked)
    // in the chosen window; cancelled orders are left out of both figures.
    db.order.aggregate({
      where: { createdAt: { gte: rangeStart }, status: { not: "CANCELLED" } },
      _count: { _all: true },
      _sum: { totalAmount: true },
    }),
    db.order.count({ where: { createdAt: { gte: rangeStart }, status: "CANCELLED" } }),
    // The orders themselves for the same window, newest first.
    db.order.findMany({
      where: { createdAt: { gte: rangeStart } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        orderNumber: true,
        createdAt: true,
        totalAmount: true,
        status: true,
        notes: true,
        adminSeenAt: true,
        store: { select: { name: true, externalCode: true } },
        items: { select: { productName: true, quantity: true } },
      },
    }),
  ]);
  const ordersReceived = orderTotals._count._all;
  const ordersValue = Number(orderTotals._sum.totalAmount ?? 0);

  const todayByUser = new Map(todayAgg.map((a) => [a.userId, a._sum]));
  const monthByUser = new Map(monthAgg.map((a) => [a.userId, a._sum]));
  const targetByUser = new Map(targets.map((t) => [t.userId, t]));

  const glanceRows: SalesmanGlanceRow[] = salesmen.map((s) => {
    const target = targetByUser.get(s.id);
    return {
      userId: s.id,
      name: s.name,
      todayOrderAmount: Number(todayByUser.get(s.id)?.orderAmount ?? 0),
      todayCollection: Number(todayByUser.get(s.id)?.collectionAmount ?? 0),
      monthOrderAmount: Number(monthByUser.get(s.id)?.orderAmount ?? 0),
      monthCollection: Number(monthByUser.get(s.id)?.collectionAmount ?? 0),
      todayTarget: Number(target?.todayTarget ?? 0),
      monthlyTarget: Number(target?.monthlyTarget ?? 0),
    };
  });

  return (
    <div className="space-y-6">
      <Link href="/team/admin/credit-map">
        <Card className="flex items-center justify-between gap-3 hover:bg-slate-50">
          <div>
            <p className="font-bold text-slate-900">Credit Party Map</p>
            <p className="text-sm text-slate-500">See every party that owes money on the map, coloured by payment age or route.</p>
          </div>
          <span className="shrink-0 text-sm font-semibold text-blue-700">Open map →</span>
        </Card>
      </Link>
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Orders Received on the App</h2>
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Order period">
            {RANGES.map((r) => (
              <Link
                key={r.key}
                href={dashboardHref({ tab, range: r.key })}
                scroll={false}
                role="tab"
                aria-selected={range === r.key}
                className={
                  range === r.key
                    ? "rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm"
                    : "rounded-lg px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-800"
                }
              >
                {r.label}
              </Link>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-blue-50 p-4">
            <p className="text-xs font-medium text-blue-800">Total orders</p>
            <p className="text-3xl font-bold text-slate-900 tabular-nums">{ordersReceived}</p>
          </div>
          <div className="rounded-xl bg-green-50 p-4">
            <p className="text-xs font-medium text-green-800">Total order value</p>
            <p className="text-3xl font-bold text-slate-900 tabular-nums">{inr(ordersValue)}</p>
          </div>
        </div>
        {cancelledCount > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            Excludes {cancelledCount} cancelled order{cancelledCount === 1 ? "" : "s"}.
          </p>
        )}
      </Card>

      <Suspense fallback={<Card><p className="text-sm text-slate-500">Loading outstanding by business...</p></Card>}>
        <BusinessLineOutstanding orgId={orgId} />
      </Suspense>

      <Card className="overflow-x-auto">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            Orders Received ({recentOrders.length}
            {ordersReceived + cancelledCount > recentOrders.length ? ` of ${ordersReceived + cancelledCount}` : ""})
          </h2>
          <Link href="/team/admin/orders" className="text-sm font-semibold text-blue-700 hover:underline">
            View all orders
          </Link>
        </div>
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3">Order #</th>
              <th className="py-2 pr-3">Time</th>
              <th className="py-2 pr-3">Shop</th>
              <th className="py-2 pr-3">Items</th>
              <th className="py-2 pr-3">Total</th>
              <th className="py-2 pr-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {recentOrders.map((o) => {
              const isOtc = !!o.notes?.startsWith("CIPLA OTC");
              const isSpecial = !!o.notes && (o.notes.includes("GOLD RATE") || o.notes.includes("SPECIAL RATE"));
              return (
                <tr key={o.id} className="border-b border-slate-100 align-top">
                  <td className="py-2 pr-3 font-mono font-semibold text-slate-900">
                    #{o.orderNumber}
                    {!o.adminSeenAt && (
                      <span className="ml-1.5 rounded-full bg-red-100 px-1.5 py-0.5 font-sans text-[10px] font-bold uppercase text-red-700">
                        New
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap text-slate-600">
                    {o.createdAt.toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "Asia/Kolkata",
                    })}
                  </td>
                  <td className="py-2 pr-3 font-medium text-slate-900">
                    {storeLabel(o.store.name, o.store.externalCode)}
                    {isOtc && (
                      <span className="ml-1.5 rounded-full bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-700">
                        CIPLA OTC
                      </span>
                    )}
                    {isSpecial && (
                      <span className="ml-1.5 rounded-full bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-700">
                        GOLD RATE
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-slate-600">
                    {o.items.length} item{o.items.length === 1 ? "" : "s"}
                    <span className="block max-w-xs truncate text-xs text-slate-400">
                      {o.items
                        .slice(0, 3)
                        .map((i) => `${i.productName.replace(/\s+/g, " ")} x${i.quantity}`)
                        .join(", ")}
                    </span>
                  </td>
                  <td className="py-2 pr-3 font-semibold whitespace-nowrap text-slate-900">
                    ₹{Number(o.totalAmount).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                  </td>
                  <td className="py-2 pr-3">
                    <OrderStatusSelect orderId={o.id} status={o.status} />
                  </td>
                </tr>
              );
            })}
            {recentOrders.length === 0 && (
              <tr>
                <td colSpan={6} className="py-5 text-center text-slate-400">
                  No orders in this period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <Card className="overflow-x-auto">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Salesmen: At a Glance</h2>
          <ExportExcelButton
            data={glanceRows.map((r) => ({
              Salesman: r.name,
              "Today Order": r.todayOrderAmount,
              "Today Target": r.todayTarget,
              "Today Collected": r.todayCollection,
              "Month Order": r.monthOrderAmount,
              "Month Target": r.monthlyTarget,
              "Month Collected": r.monthCollection,
            }))}
            filename="salesmen-at-a-glance"
          />
        </div>
        <SalesmanGlanceTable rows={glanceRows} />
      </Card>

      <div id="activity">
        <Card>
          <FilterBar
            routes={routes.map((r) => ({ id: r.id, label: r.name }))}
            employees={employees.map((e) => ({ id: e.id, label: `${e.name} (${e.role})` }))}
            values={params}
          />
        </Card>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            All Activity ({records.length} record{records.length === 1 ? "" : "s"})
          </h2>
          <ExportExcelButton
            data={records.map((r) => ({
              Date: r.date.toLocaleString(),
              Type: r.type,
              Employee: r.employeeName,
              Role: r.role,
              Route: r.routeName ?? "",
              Store: r.storeName ?? "",
              Collection: r.collection ?? "",
              "Order Amount": r.orderAmount ?? "",
              Reason: r.reason ?? "",
            }))}
            filename="all-activity"
          />
        </div>
        <RecordsTable records={records} />
      </Card>

      <Suspense fallback={<Card><p className="text-sm text-slate-500">Loading app adoption and login activity...</p></Card>}>
        <LoginActivitySections orgId={orgId} />
      </Suspense>
    </div>
  );
}
