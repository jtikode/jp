"use server";

import { assertRole } from "@/lib/permissions";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { storeIdsOfRoute } from "@/lib/routeOutstanding";
import { toWhatsAppNumber } from "@/lib/waLink";
import { getSession } from "@/lib/session";
import type { MessageBill } from "@/lib/routeMessages";
import { financialYearStart } from "@/lib/fiscalYear";
import { getStartOfIstDayUtc } from "@/lib/istTime";
import type { ReminderInfo } from "@/actions/fieldActions";

export interface HomeParty {
  storeId: string;
  name: string;
  code: string | null;
  /** WhatsApp number (digits with 91), or null when none on file. */
  whatsapp: string | null;
  total: number;
  bills: MessageBill[];
  /** 0 = owes money, 1 = bought this financial year, 2 = the rest. */
  tier: 0 | 1 | 2;
  /** Latest visit tap today, if any. */
  todayMark: { outcome: "MET" | "NOT_MET"; at: string } | null;
  /** This salesman's open follow-ups for the party. */
  reminders: ReminderInfo[];
}

const ddmmyyyy = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" }).replace(/\//g, "-");

/**
 * Every party on one of the salesman's own routes with its bills. Parties that
 * owe money come first (largest first), then parties that bought in this
 * financial year (biggest buyers first), then the rest in visit order.
 */
export async function getMyRouteParties(routeId: string): Promise<HomeParty[]> {
  const me = await assertRole(["SALESMAN"]);
  if (typeof routeId !== "string" || !/^[a-z0-9]{10,40}$/i.test(routeId)) return [];
  const db = getOrgScopedDb(me.orgId);
  const mine = await db.routeAssignment.findFirst({ where: { userId: me.userId, routeId }, select: { id: true } });
  if (!mine) return [];

  const storeIds = await storeIdsOfRoute(me.orgId, routeId);
  if (storeIds.length === 0) return [];
  const fyStart = financialYearStart();
  const dayStart = getStartOfIstDayUtc();
  const [stores, entries, history, orders, fyBills, marks, reminders] = await Promise.all([
    db.store.findMany({
      where: { id: { in: storeIds } },
      select: { id: true, name: true, externalCode: true, phone: true, orderGiverWhatsapp: true, visitSequence: true },
    }),
    db.ledgerEntry.findMany({
      where: { storeId: { in: storeIds }, outstandingAmount: { not: 0 } },
      select: { storeId: true, invoiceNo: true, invoiceDate: true, dueDate: true, outstandingAmount: true, importedAt: true },
    }),
    // Party-wise item sales report: what each party bought.
    db.fastOrderItem.groupBy({ by: ["storeId"], where: { storeId: { in: storeIds } }, _sum: { totalValue: true } }),
    db.order.groupBy({
      by: ["storeId"],
      where: { storeId: { in: storeIds }, status: { not: "CANCELLED" }, createdAt: { gte: fyStart } },
      _sum: { totalAmount: true },
    }),
    db.ledgerEntry.groupBy({ by: ["storeId"], where: { storeId: { in: storeIds }, invoiceDate: { gte: fyStart } }, _count: { _all: true } }),
    db.partyVisitMark.findMany({
      where: { userId: me.userId, storeId: { in: storeIds }, createdAt: { gte: dayStart } },
      orderBy: { createdAt: "desc" },
      select: { storeId: true, outcome: true, createdAt: true },
    }),
    db.partyReminder.findMany({
      where: { userId: me.userId, storeId: { in: storeIds }, status: "OPEN" },
      orderBy: { dueDate: "asc" },
      select: { id: true, storeId: true, kind: true, handler: true, dueDate: true, note: true },
    }),
  ]);

  const bought = new Map<string, number>();
  for (const h of history) bought.set(h.storeId, (bought.get(h.storeId) ?? 0) + Number(h._sum.totalValue ?? 0));
  for (const o of orders) bought.set(o.storeId, (bought.get(o.storeId) ?? 0) + Number(o._sum.totalAmount ?? 0));
  const billedThisYear = new Set(fyBills.map((b) => b.storeId));
  const markByStore = new Map<string, { outcome: "MET" | "NOT_MET"; at: string }>();
  for (const m of marks) if (!markByStore.has(m.storeId)) markByStore.set(m.storeId, { outcome: m.outcome as "MET" | "NOT_MET", at: m.createdAt.toISOString() });
  const remindersByStore = new Map<string, ReminderInfo[]>();
  for (const r of reminders) {
    const list = remindersByStore.get(r.storeId) ?? [];
    list.push({ id: r.id, kind: r.kind as ReminderInfo["kind"], handler: r.handler as ReminderInfo["handler"], dueDate: r.dueDate.toISOString().slice(0, 10), note: r.note });
    remindersByStore.set(r.storeId, list);
  }

  const billsByStore = new Map<string, typeof entries>();
  for (const e of entries) billsByStore.set(e.storeId, [...(billsByStore.get(e.storeId) ?? []), e]);

  return stores
    .map((s) => {
      const rows = (billsByStore.get(s.id) ?? []).sort(
        (a, b) => (a.invoiceDate?.getTime() ?? Infinity) - (b.invoiceDate?.getTime() ?? Infinity),
      );
      const asOn = rows.length ? Math.max(...rows.map((r) => r.importedAt.getTime())) : Date.now();
      const bills: MessageBill[] = rows.map((r) => {
        const from = r.dueDate ?? r.invoiceDate;
        return {
          no: r.invoiceNo ?? "-",
          date: r.invoiceDate ? ddmmyyyy(r.invoiceDate) : "-",
          amount: Math.round(Number(r.outstandingAmount)),
          days: from ? Math.max(0, Math.floor((asOn - from.getTime()) / 86_400_000)) : null,
        };
      });
      const total = bills.reduce((a, b) => a + b.amount, 0);
      const score = bought.get(s.id) ?? 0;
      const tier: 0 | 1 | 2 = total > 0 ? 0 : score > 0 || billedThisYear.has(s.id) ? 1 : 2;
      return {
        storeId: s.id,
        name: s.name.replace(/\s+/g, " ").trim(),
        code: s.externalCode,
        whatsapp: (s.phone && toWhatsAppNumber(s.phone)) || (s.orderGiverWhatsapp && toWhatsAppNumber(s.orderGiverWhatsapp)) || null,
        total,
        bills,
        tier,
        todayMark: markByStore.get(s.id) ?? null,
        reminders: remindersByStore.get(s.id) ?? [],
        score,
        seq: s.visitSequence ?? Number.MAX_SAFE_INTEGER,
      };
    })
    .sort((a, b) => a.tier - b.tier || (a.tier === 0 ? b.total - a.total : a.tier === 1 ? b.score - a.score : 0) || a.seq - b.seq || a.name.localeCompare(b.name))
    .map((p): HomeParty => ({
      storeId: p.storeId,
      name: p.name,
      code: p.code,
      whatsapp: p.whatsapp,
      total: p.total,
      bills: p.bills,
      tier: p.tier,
      todayMark: p.todayMark,
      reminders: p.reminders,
    }));
}

/**
 * Re-issues the staff sign-in cookie with a fresh lifetime, so a salesman who
 * opens the app at least once in 400 days is never signed out unless they
 * press Log out. Called quietly from the app once a day.
 */
export async function keepStaffSignedIn(): Promise<void> {
  const session = await getSession();
  if (!session.userId || !session.orgId || !session.role) return;
  await session.save();
}
