import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { getSeriesSession } from "@/lib/seriesSession";
import { billSeries } from "@/lib/billSeries";
import { toWhatsAppNumber } from "@/lib/waLink";

/**
 * The signed-in series login, or null. Re-read from the database each time, so
 * deactivating a login or changing its series takes effect on the next page load.
 */
export async function getSeriesViewer() {
  const session = await getSeriesSession();
  if (!session.loginId || !session.orgId) return null;
  const db = getOrgScopedDb(session.orgId);
  const login = await db.seriesLogin.findFirst({
    where: { id: session.loginId, active: true },
    select: { name: true, series: true },
  });
  return login ? { orgId: session.orgId, loginId: session.loginId, name: login.name, series: login.series } : null;
}

/**
 * Notes that the login looked at its list, so the admin can see who is checking.
 * A login stays signed in for a month, so the password sign-in alone is not
 * enough. Written at most once in ten minutes.
 */
export async function markSeriesOpened(orgId: string, loginId: string) {
  const now = new Date();
  await getOrgScopedDb(orgId).seriesLogin.updateMany({
    where: { id: loginId, OR: [{ lastLoginAt: null }, { lastLoginAt: { lt: new Date(now.getTime() - 10 * 60_000) } }] },
    data: { lastLoginAt: now },
  });
}

export interface SeriesBill {
  id: string;
  series: string;
  invoiceNo: string;
  invoiceDate: string | null;
  dueDate: string | null;
  amount: number;
  outstanding: number;
}

export interface SeriesParty {
  storeId: string;
  name: string;
  code: string | null;
  route: string | null;
  phone: string | null;
  bills: SeriesBill[];
}

/** Party-wise outstanding made up of bills in the allowed series and nothing else. */
export async function getSeriesOutstanding(orgId: string, allowed: string[]) {
  const db = getOrgScopedDb(orgId);
  const wanted = new Set(allowed);

  const [entries, lastUpload] = await Promise.all([
    db.ledgerEntry.findMany({
      where: { NOT: { outstandingAmount: 0 } },
      orderBy: { invoiceDate: "asc" },
      select: { id: true, storeId: true, invoiceNo: true, invoiceDate: true, dueDate: true, amount: true, outstandingAmount: true },
    }),
    db.importBatch.findFirst({ where: { importType: "OUTSTANDING" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);

  const billsByStore = new Map<string, SeriesBill[]>();
  for (const e of entries) {
    const series = billSeries(e.invoiceNo);
    if (!series || !wanted.has(series)) continue;
    const list = billsByStore.get(e.storeId) ?? [];
    list.push({
      id: e.id,
      series,
      invoiceNo: e.invoiceNo as string,
      invoiceDate: e.invoiceDate?.toISOString() ?? null,
      dueDate: e.dueDate?.toISOString() ?? null,
      amount: Number(e.amount),
      outstanding: Number(e.outstandingAmount),
    });
    billsByStore.set(e.storeId, list);
  }

  const stores = await db.store.findMany({
    where: { id: { in: [...billsByStore.keys()] } },
    select: { id: true, name: true, externalCode: true, phone: true, orderGiverWhatsapp: true, route: { select: { name: true } } },
  });

  const parties: SeriesParty[] = stores.map((s) => ({
    storeId: s.id,
    name: s.name,
    code: s.externalCode,
    route: s.route?.name ?? null,
    phone: [s.phone, s.orderGiverWhatsapp].find((p) => p && toWhatsAppNumber(p)) ?? null,
    bills: billsByStore.get(s.id) ?? [],
  }));

  return { parties, updatedAt: lastUpload?.createdAt ?? null };
}
