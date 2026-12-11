import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import { StoreSearchList } from "@/components/salesman/StoreSearchList";
import { getLang } from "@/lib/langCookie";
import { t } from "@/lib/i18n";

export default async function SalesmanStoresPage() {
  const session = await requireRole(["SALESMAN"]);
  const db = getOrgScopedDb(session.orgId as string);
  const lang = await getLang();

  const assignments = await db.routeAssignment.findMany({
    where: { userId: session.userId },
    select: { routeId: true },
  });
  const routeIds = assignments.map((a) => a.routeId);

  const stores = await db.store.findMany({
    where: routeIds.length > 0 ? { routeId: { in: routeIds } } : {},
    include: { route: true },
    orderBy: { name: "asc" },
  });

  const outstandingByStore = await db.ledgerEntry.groupBy({
    by: ["storeId"],
    where: { storeId: { in: stores.map((s) => s.id) } },
    _sum: { outstandingAmount: true },
  });
  const outstandingMap = new Map(
    outstandingByStore.map((o) => [o.storeId, Number(o._sum.outstandingAmount ?? 0)]),
  );

  const unpaid = await db.ledgerEntry.groupBy({
    by: ["storeId"],
    where: { storeId: { in: stores.map((s) => s.id) }, outstandingAmount: { gt: 0 } },
    _min: { invoiceDate: true },
  });
  const oldestMap = new Map(unpaid.map((u) => [u.storeId, u._min?.invoiceDate?.toISOString() ?? null]));

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-xl font-bold text-slate-900">{t(lang, "chemist_list")}</h1>
      <StoreSearchList
        lang={lang}
        stores={stores.map((s) => ({
          id: s.id,
          name: s.name,
          externalCode: s.externalCode,
          address: s.address,
          routeName: s.route?.name,
          latitude: s.latitude,
          longitude: s.longitude,
          outstandingAmount: outstandingMap.get(s.id) ?? 0,
          oldestBill: oldestMap.get(s.id) ?? null,
        }))}
      />
    </div>
  );
}
