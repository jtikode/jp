import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { dueColour, type DueColour } from "@/lib/dueAge";
import { db } from "@/lib/db";

// Where each credit party sits on the map.
//   exact – GPS saved from a real visit
//   area  – placed by the area and town in the address
//   town  – placed by the town or village only
//   rough – only the route name, a taluka centre or a spot outside the region
export type PinPrecision = "exact" | "area" | "town" | "rough";

// Saved positions, keyed by store code: [latitude, longitude, a | t | r].
// These came from the address text, not from GPS, so they are a tentative map.
// They live in the database (business snapshot, key `creditMapPins`), not in the
// repository, because they place customers' shops.
type SavedPins = Record<string, [number, number, "a" | "t" | "r"]>;

async function loadSavedPins(orgId: string): Promise<SavedPins> {
  const row = await db.businessSnapshot.findUnique({ where: { orgId } });
  return (row?.content as unknown as { creditMapPins?: SavedPins } | null)?.creditMapPins ?? {};
}

const SAVED_PRECISION = { a: "area", t: "town", r: "rough" } as const;

export interface CreditPin {
  storeId: string;
  name: string;
  code: string | null;
  address: string;
  route: string;
  outstanding: number;
  colour: DueColour;
  lat: number;
  lng: number;
  precision: PinPrecision;
}

export interface UnplacedParty {
  storeId: string;
  name: string;
  code: string | null;
  address: string;
  route: string;
  outstanding: number;
}

export interface CreditMapData {
  pins: CreditPin[];
  unplaced: UnplacedParty[];
  totalOutstanding: number;
}

/**
 * Every party that owes money, with its position on the map. The payment colour
 * is worked out fresh on each call from the bills in the ledger, so it always
 * matches the latest outstanding upload. `routeIds` limits the list to the
 * stores of those routes (a store's own route or one it was added to).
 */
export async function getCreditMap(orgId: string, options: { routeIds?: string[] } = {}): Promise<CreditMapData> {
  const db = getOrgScopedDb(orgId);
  const { routeIds } = options;

  if (routeIds && routeIds.length === 0) return { pins: [], unplaced: [], totalOutstanding: 0 };

  const routeFilter = routeIds
    ? { OR: [{ routeId: { in: routeIds } }, { routeStores: { some: { routeId: { in: routeIds } } } }] }
    : {};

  const stores = await db.store.findMany({
    where: routeFilter,
    select: {
      id: true,
      name: true,
      externalCode: true,
      address: true,
      latitude: true,
      longitude: true,
      route: { select: { name: true } },
    },
  });
  const storeIds = stores.map((s) => s.id);
  if (storeIds.length === 0) return { pins: [], unplaced: [], totalOutstanding: 0 };

  const [savedPins, sums, oldest] = await Promise.all([
    loadSavedPins(orgId),
    db.ledgerEntry.groupBy({
      by: ["storeId"],
      where: { storeId: { in: storeIds } },
      _sum: { outstandingAmount: true },
    }),
    // Credits are left out, so an old unused credit never makes a party look overdue.
    db.ledgerEntry.groupBy({
      by: ["storeId"],
      where: { storeId: { in: storeIds }, outstandingAmount: { gt: 0 } },
      _min: { invoiceDate: true },
    }),
  ]);
  const owed = new Map(sums.map((s) => [s.storeId, Number(s._sum.outstandingAmount ?? 0)]));
  const oldestBill = new Map(oldest.map((o) => [o.storeId, o._min?.invoiceDate ?? null]));

  const now = new Date();
  const pins: CreditPin[] = [];
  const unplaced: UnplacedParty[] = [];
  let totalOutstanding = 0;

  for (const store of stores) {
    const outstanding = owed.get(store.id) ?? 0;
    if (outstanding <= 0) continue;
    totalOutstanding += outstanding;

    const base = {
      storeId: store.id,
      name: store.name,
      code: store.externalCode,
      address: store.address,
      route: store.route?.name ?? "No route",
      outstanding,
    };

    let spot: { lat: number; lng: number; precision: PinPrecision } | null = null;
    if (store.latitude != null && store.longitude != null) {
      spot = { lat: store.latitude, lng: store.longitude, precision: "exact" };
    } else {
      const saved = store.externalCode ? savedPins[store.externalCode] : undefined;
      if (saved) spot = { lat: saved[0], lng: saved[1], precision: SAVED_PRECISION[saved[2]] };
    }

    if (spot) pins.push({ ...base, ...spot, colour: dueColour(oldestBill.get(store.id) ?? null, now) });
    else unplaced.push(base);
  }

  pins.sort((a, b) => b.outstanding - a.outstanding);
  unplaced.sort((a, b) => b.outstanding - a.outstanding);
  return { pins, unplaced, totalOutstanding };
}
