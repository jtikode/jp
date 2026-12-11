import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { istDateKey } from "@/lib/followUp";
import { getEndOfIstMonthUtc, getIstMonthKey, getStartOfIstMonthUtc, makeIstDateUtc } from "@/lib/istTime";
import { storeIdsOfRoute } from "@/lib/routeOutstanding";

export interface MarkRow {
  id: string;
  userId: string;
  userName: string;
  storeId: string;
  storeName: string;
  outcome: "MET" | "NOT_MET";
  at: Date;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
}

export interface ReminderRow {
  id: string;
  userId: string;
  userName: string;
  storeId: string;
  storeName: string;
  kind: "PAYMENT" | "ORDER" | "ISSUE";
  handler: "SELF" | "OFFICE";
  dueDate: string;
  note: string;
  status: "OPEN" | "DONE";
  overdue: boolean;
  createdAt: Date;
  doneAt: Date | null;
  doneByName: string | null;
}

export interface PersonStats {
  userId: string;
  name: string;
  /** Parties on the salesman's routes. */
  partiesOnRoutes: number;
  /** Different parties visited this month (photo visits + quick visit taps). */
  partiesVisited: number;
  visitsMet: number;
  visitsNotMet: number;
  followUpsMade: number;
  followUpsDone: number;
  followUpsOpen: number;
  followUpsOverdue: number;
  ordersBooked: number;
  ordersValue: number;
}

export interface FieldStats {
  monthKey: string;
  people: PersonStats[];
  marks: MarkRow[];
  reminders: ReminderRow[];
}

/** First and last instant of an IST month given "YYYY-MM" (this month if missing or invalid). */
export function monthRange(monthParam?: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(monthParam ?? "");
  const anchor = m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? makeIstDateUtc(Number(m[1]), Number(m[2]) - 1, 1) : new Date();
  return { from: getStartOfIstMonthUtc(anchor), to: getEndOfIstMonthUtc(anchor), monthKey: getIstMonthKey(anchor) };
}

/**
 * What the field team did in a month: visit taps, follow-ups left, and orders
 * booked in a party's name. Used by the salesman's own performance page
 * (`onlyUserId`) and by the admin Field Activity page (everyone).
 */
export async function loadFieldStats(orgId: string, monthParam?: string, onlyUserId?: string): Promise<FieldStats> {
  const db = getOrgScopedDb(orgId);
  const { from, to, monthKey } = monthRange(monthParam);
  const userFilter = onlyUserId ? { userId: onlyUserId } : {};

  const users = await db.user.findMany({
    where: { role: "SALESMAN", ...(onlyUserId ? { id: onlyUserId } : { active: true }) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const [markRows, photoVisits, remRows, assignments] = await Promise.all([
    db.partyVisitMark.findMany({
      where: { ...userFilter, createdAt: { gte: from, lte: to } },
      orderBy: { createdAt: "desc" },
      select: { id: true, userId: true, userName: true, storeId: true, outcome: true, createdAt: true, latitude: true, longitude: true, accuracy: true, store: { select: { name: true } } },
    }),
    db.visit.findMany({ where: { ...userFilter, visitDate: { gte: from, lte: to } }, select: { userId: true, storeId: true } }),
    db.partyReminder.findMany({
      // Everything made this month, plus anything still open from before.
      where: { ...userFilter, OR: [{ createdAt: { gte: from, lte: to } }, { status: "OPEN" }] },
      orderBy: [{ status: "asc" }, { dueDate: "asc" }],
      take: 500,
      select: { id: true, userId: true, userName: true, storeId: true, kind: true, handler: true, dueDate: true, note: true, status: true, createdAt: true, doneAt: true, doneByName: true, store: { select: { name: true } } },
    }),
    db.routeAssignment.findMany({ where: onlyUserId ? { userId: onlyUserId } : {}, select: { userId: true, routeId: true } }),
  ]);

  const today = istDateKey();
  const marks: MarkRow[] = markRows.map((m) => ({
    id: m.id,
    userId: m.userId,
    userName: m.userName,
    storeId: m.storeId,
    storeName: m.store.name.replace(/\s+/g, " ").trim(),
    outcome: m.outcome as MarkRow["outcome"],
    at: m.createdAt,
    latitude: m.latitude,
    longitude: m.longitude,
    accuracy: m.accuracy,
  }));
  const reminders: ReminderRow[] = remRows.map((r) => {
    const dueDate = r.dueDate.toISOString().slice(0, 10);
    return {
      id: r.id,
      userId: r.userId,
      userName: r.userName,
      storeId: r.storeId,
      storeName: r.store.name.replace(/\s+/g, " ").trim(),
      kind: r.kind as ReminderRow["kind"],
      handler: r.handler as ReminderRow["handler"],
      dueDate,
      note: r.note,
      status: r.status as ReminderRow["status"],
      overdue: r.status === "OPEN" && dueDate < today,
      createdAt: r.createdAt,
      doneAt: r.doneAt,
      doneByName: r.doneByName,
    };
  });

  const routeIdsByUser = new Map<string, string[]>();
  for (const a of assignments) routeIdsByUser.set(a.userId, [...(routeIdsByUser.get(a.userId) ?? []), a.routeId]);
  const routeStoreCache = new Map<string, string[]>();
  const storesOf = async (routeId: string) => {
    if (!routeStoreCache.has(routeId)) routeStoreCache.set(routeId, await storeIdsOfRoute(orgId, routeId));
    return routeStoreCache.get(routeId)!;
  };

  const people: PersonStats[] = [];
  for (const u of users) {
    const stores = new Set((await Promise.all((routeIdsByUser.get(u.id) ?? []).map(storesOf))).flat());
    const mine = marks.filter((m) => m.userId === u.id);
    const visited = new Set([...mine.map((m) => m.storeId), ...photoVisits.filter((v) => v.userId === u.id).map((v) => v.storeId)]);
    const rems = reminders.filter((r) => r.userId === u.id);
    const made = rems.filter((r) => r.createdAt >= from && r.createdAt <= to);
    const booked = await db.order.aggregate({
      where: { createdAt: { gte: from, lte: to }, status: { not: "CANCELLED" }, notes: { contains: `Booked by ${u.name} (salesman)` } },
      _count: { _all: true },
      _sum: { totalAmount: true },
    });
    people.push({
      userId: u.id,
      name: u.name,
      partiesOnRoutes: stores.size,
      partiesVisited: visited.size,
      visitsMet: mine.filter((m) => m.outcome === "MET").length + photoVisits.filter((v) => v.userId === u.id).length,
      visitsNotMet: mine.filter((m) => m.outcome === "NOT_MET").length,
      followUpsMade: made.length,
      followUpsDone: made.filter((r) => r.status === "DONE").length,
      followUpsOpen: rems.filter((r) => r.status === "OPEN").length,
      followUpsOverdue: rems.filter((r) => r.overdue).length,
      ordersBooked: booked._count._all,
      ordersValue: Number(booked._sum.totalAmount ?? 0),
    });
  }
  return { monthKey, people, marks, reminders };
}
