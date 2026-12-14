import { getOrgScopedDb } from "@/lib/orgScopedDb";

export const NO_ROUTE = "none";

export interface CallStore {
  id: string;
  name: string;
  externalCode: string | null;
  address: string;
  phone: string | null;
}

export interface CallRoute {
  id: string;
  name: string;
  storeIds: string[];
}

const DAY_NAME = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "Asia/Kolkata" });
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * A telecaller's territory, route by route: the routes the admin gave them, or
 * every route when none are assigned. A shop on two routes appears in both, the
 * same as on the salesman's screens.
 */
export async function getTelecallerRoutes(orgId: string, userId: string) {
  const db = getOrgScopedDb(orgId);
  const [assignments, allRoutes, listed, allStores, schedule] = await Promise.all([
    db.routeAssignment.findMany({ where: { userId }, select: { routeId: true } }),
    db.route.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.routeStore.findMany({ select: { routeId: true, storeId: true } }),
    db.store.findMany({
      select: { id: true, name: true, externalCode: true, address: true, phone: true, routeId: true },
    }),
    db.telecallerCallSchedule.findMany({ select: { routeId: true, dayOfWeek: true } }),
  ]);

  const mine = new Set(assignments.map((a) => a.routeId));
  const members = new Map<string, Set<string>>();
  const add = (routeId: string, storeId: string) => {
    if (!members.has(routeId)) members.set(routeId, new Set());
    members.get(routeId)!.add(storeId);
  };
  for (const s of allStores) if (s.routeId) add(s.routeId, s.id);
  for (const r of listed) add(r.routeId, r.storeId);

  const routes: CallRoute[] = allRoutes
    .filter((r) => mine.size === 0 || mine.has(r.id))
    .map((r) => ({ id: r.id, name: r.name, storeIds: [...(members.get(r.id) ?? [])] }));

  if (mine.size === 0) {
    const routed = new Set([...members.values()].flatMap((m) => [...m]));
    const loose = allStores.filter((s) => !routed.has(s.id)).map((s) => s.id);
    if (loose.length > 0) routes.push({ id: NO_ROUTE, name: "No route", storeIds: loose });
  }

  const inScope = new Set(routes.flatMap((r) => r.storeIds));
  const stores = new Map<string, CallStore>(allStores.filter((s) => inScope.has(s.id)).map((s) => [s.id, s]));

  const today = DAYS.indexOf(DAY_NAME.format(new Date()));
  const dueToday = new Set(schedule.filter((s) => s.dayOfWeek === today).map((s) => s.routeId));

  return { routes, stores, dueToday };
}

/** Shops by name or account code, for the search box on the call screens. */
export function searchStores(stores: Map<string, CallStore>, query: string): CallStore[] {
  const term = query.trim().toLowerCase();
  if (term.length < 2) return [];
  return [...stores.values()].filter((s) => `${s.externalCode ?? ""} ${s.name} ${s.phone ?? ""}`.toLowerCase().includes(term));
}
