import { getOrgScopedDb } from "@/lib/orgScopedDb";

export const NO_ROUTE = "none";

export interface CalendarParty {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  spare: boolean;
  /** "26 Dec by Amar", or null while still to give. */
  given: string | null;
}

export interface CalendarRoute {
  id: string;
  name: string;
  salesmen: string[];
  /** True when the route belongs to the signed-in salesman. */
  mine: boolean;
  parties: CalendarParty[];
}

/** The address without the drug licence, GST and phone text the billing export adds. */
function shortAddress(address: string) {
  return address
    .split(/\b(?:DL|TXN|GSTIN|M)\s*[:.]/i)[0]
    .replace(/\s+/g, " ")
    .replace(/[\s,.-]+$/, "")
    .trim()
    .slice(0, 60);
}

const tenDigits = (phone: string | null) => {
  const d = (phone ?? "").replace(/\D/g, "").slice(-10);
  return d.length === 10 ? d : "";
};

const givenOn = (at: Date) => at.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/**
 * The calendar list by route. A salesman gets their own routes and the routes
 * no salesman covers; the admin (no userId) gets everything.
 */
export async function loadCalendarRoutes(orgId: string, userId?: string): Promise<CalendarRoute[]> {
  const db = getOrgScopedDb(orgId);
  const [gifts, assignments] = await Promise.all([
    db.calendarGift.findMany({
      select: {
        id: true,
        spare: true,
        givenAt: true,
        givenByName: true,
        store: {
          select: { name: true, externalCode: true, address: true, phone: true, orderGiverWhatsapp: true, routeId: true, route: { select: { name: true } } },
        },
      },
    }),
    db.routeAssignment.findMany({
      where: { user: { role: "SALESMAN" } },
      select: { routeId: true, userId: true, user: { select: { name: true } } },
    }),
  ]);

  const routes = new Map<string, CalendarRoute>();
  for (const g of gifts) {
    const id = g.store.routeId ?? NO_ROUTE;
    let route = routes.get(id);
    if (!route) {
      const on = assignments.filter((a) => a.routeId === id);
      route = {
        id,
        name: g.store.route?.name ?? "No route",
        salesmen: [...new Set(on.map((a) => a.user.name))],
        mine: !!userId && on.some((a) => a.userId === userId),
        parties: [],
      };
      routes.set(id, route);
    }
    route.parties.push({
      id: g.id,
      name: g.store.name,
      code: g.store.externalCode ?? "",
      address: shortAddress(g.store.address),
      phone: tenDigits(g.store.phone) || tenDigits(g.store.orderGiverWhatsapp),
      spare: g.spare,
      given: g.givenAt ? `${givenOn(g.givenAt)}${g.givenByName ? ` by ${g.givenByName}` : ""}` : null,
    });
  }

  const all = [...routes.values()].filter((r) => !userId || r.mine || r.salesmen.length === 0);
  for (const r of all) r.parties.sort((a, b) => a.name.localeCompare(b.name));
  return all.sort((a, b) => Number(b.mine) - Number(a.mine) || b.parties.length - a.parties.length);
}

export function progress(parties: CalendarParty[]) {
  const due = parties.filter((p) => !p.spare);
  return { total: due.length, given: due.filter((p) => p.given).length };
}
