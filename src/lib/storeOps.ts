import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { getStartOfIstDayUtc, getStartOfIstMonthUtc } from "@/lib/istTime";
import { istDateKey, addDaysToKey } from "@/lib/followUp";

const DAY_MS = 86_400_000;
export const LOW_STOCK_UNITS = 10;
export const EXPIRY_WINDOW_DAYS = 90;

/** Orders, stock, expiry, uploads, tasks and which features are being used. Read-only. */
export async function loadStoreOperations(orgId: string) {
  const db = getOrgScopedDb(orgId);
  const now = new Date();
  const today = getStartOfIstDayUtc(now);
  const since = (days: number) => new Date(today.getTime() - (days - 1) * DAY_MS);
  const notCancelled = { not: "CANCELLED" as const };

  const [orders30, latestOrders] = await Promise.all([
    db.order.findMany({
      where: { createdAt: { gte: since(30) }, status: notCancelled },
      select: { createdAt: true, totalAmount: true, storeId: true, status: true },
    }),
    db.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, orderNumber: true, createdAt: true, totalAmount: true, status: true, store: { select: { name: true } } },
    }),
  ]);

  const summary = (days: number) => {
    const rows = orders30.filter((o) => o.createdAt >= since(days));
    return {
      count: rows.length,
      amount: rows.reduce((s, o) => s + Number(o.totalAmount), 0),
      shops: new Set(rows.map((o) => o.storeId)).size,
    };
  };
  const todayKey = istDateKey(now);
  const daily = Array.from({ length: 14 }, (_, i) => {
    const key = addDaysToKey(todayKey, i - 13);
    const rows = orders30.filter((o) => istDateKey(o.createdAt) === key);
    return { key, count: rows.length, amount: rows.reduce((s, o) => s + Number(o.totalAmount), 0) };
  });

  // Stock: what shops actually ordered recently matters more than the whole list.
  const [items, productCounts] = await Promise.all([
    db.orderItem.findMany({
      where: { order: { createdAt: { gte: since(30) }, status: notCancelled } },
      select: { productId: true, quantity: true, order: { select: { storeId: true } } },
    }),
    Promise.all([
      db.product.count({ where: { active: true } }),
      db.product.count({ where: { active: true, stock: { lte: 0 } } }),
      db.product.count({ where: { active: true, stock: { gte: 1, lte: LOW_STOCK_UNITS } } }),
      db.product.count({ where: { active: true, stock: null } }),
    ]),
  ]);
  const demand = new Map<string, { qty: number; shops: Set<string> }>();
  for (const i of items) {
    const row = demand.get(i.productId) ?? { qty: 0, shops: new Set<string>() };
    row.qty += i.quantity;
    row.shops.add(i.order.storeId);
    demand.set(i.productId, row);
  }
  const shortProducts = await db.product.findMany({
    where: { id: { in: [...demand.keys()] }, active: true, stock: { lte: LOW_STOCK_UNITS } },
    select: { id: true, name: true, company: true, stock: true },
  });
  const shortStock = shortProducts
    .map((p) => ({
      id: p.id,
      name: p.name,
      company: p.company,
      stock: p.stock ?? 0,
      ordered: demand.get(p.id)!.qty,
      shops: demand.get(p.id)!.shops.size,
    }))
    .sort((a, b) => b.shops - a.shops || b.ordered - a.ordered);

  const expiring = await db.product.findMany({
    where: { active: true, stock: { gt: 0 }, nearestExpiry: { not: null, lt: new Date(now.getTime() + EXPIRY_WINDOW_DAYS * DAY_MS) } },
    orderBy: { nearestExpiry: "asc" },
    select: { id: true, name: true, company: true, stock: true, nearestExpiry: true },
  });

  const batches = await db.importBatch.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { importType: true, fileName: true, rowCount: true, createdAt: true },
  });
  const uploads = [...new Map(batches.slice().reverse().map((b) => [b.importType, b])).values()].map((b) => ({
    ...b,
    daysAgo: Math.floor((today.getTime() - getStartOfIstDayUtc(b.createdAt).getTime()) / DAY_MS),
  }));

  const [tasks, visits, attendance, calls, stockCounts, paymentReports, followUps] = await Promise.all([
    db.taskOccurrence.groupBy({ by: ["status"], where: { scheduledDate: { gte: since(7), lt: new Date(today.getTime() + DAY_MS) } }, _count: true }),
    db.visit.count({ where: { visitDate: { gte: since(30) } } }),
    db.attendance.count({ where: { date: { gte: since(30) } } }),
    db.telecallerLog.count({ where: { contactDate: { gte: since(30) } } }),
    db.stockCount.count({ where: { date: { gte: since(30) } } }),
    db.paymentReport.count({ where: { createdAt: { gte: since(30) } } }),
    db.paymentFollowUp.count({ where: { createdAt: { gte: since(30) }, step: { not: "ORDER" } } }),
  ]);

  const [activeProducts, outOfStock, lowStock, noStockFigure] = productCounts;
  // Expiry is a month (saved as its 1st): stock is good until that month ends.
  const thisMonth = getStartOfIstMonthUtc(now);

  return {
    orders: {
      today: summary(1),
      week: summary(7),
      month: summary(30),
      stillPending: orders30.filter((o) => o.status === "PENDING").length,
      daily,
      latest: latestOrders.map((o) => ({
        id: o.id,
        number: o.orderNumber,
        store: o.store.name,
        amount: Number(o.totalAmount),
        status: o.status as string,
        createdAt: o.createdAt,
      })),
    },
    stock: { activeProducts, outOfStock, lowStock, noStockFigure, shortStock },
    expiry: {
      expired: expiring.filter((p) => p.nearestExpiry! < thisMonth),
      soon: expiring.filter((p) => p.nearestExpiry! >= thisMonth),
    },
    uploads,
    tasks: tasks.map((t) => ({ status: t.status as string, count: t._count })),
    usage: [
      { label: "Salesman visits logged", count: visits },
      { label: "Attendance entries", count: attendance },
      { label: "Telecaller call logs", count: calls },
      { label: "Warehouse stock counts", count: stockCounts },
      { label: "Payments reported by shops", count: paymentReports },
      { label: "Payment follow-ups saved", count: followUps },
    ],
  };
}
