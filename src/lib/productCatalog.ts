import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { getOrgScopedDb } from "@/lib/orgScopedDb";

export interface CatalogProduct {
  id: string;
  name: string;
  company: string | null;
  unit: string | null;
  price: number;
  mrp: number | null;
  taxPercent: number | null;
  scheme: string | null;
  composition: string | null;
  category: string | null;
  imageUrl: string | null;
  onRequest: boolean;
  stock: number | null;
  // Soonest expiry across this product's batches, from the last stock &
  // expiry upload — shown as a fallback whenever the item isn't one of the
  // curated Clearance picks (which carry their own, possibly more current,
  // expiryDate via ExpiryItem).
  nearestExpiry: string | null;
}

// Shared, cached read of an org's active catalog. Every retailer-facing
// browse/compare page (products, lowest-rate, hot-selling/dead-stock
// scoring) reads from this instead of hitting Postgres directly, so many
// concurrent retailers share one query per org instead of each triggering
// their own full-table scan. Purely a display cache — placeOrder always
// re-reads Product.price fresh from the database at submit time, so a
// price shown here being up to a minute stale can never change what a
// retailer is actually charged.
// Not unstable_cache: the catalog (8,000+ items) is over Next's 2 MB data-cache
// limit, so Next silently refused to store it and every page refetched it.
async function loadActiveCatalog(orgId: string): Promise<CatalogProduct[]> {
  // One JSON text built by Postgres instead of 8,000+ rows decoded one by one:
  // far less work for the small app server.
  const db = getOrgScopedDb(orgId);
  const rows = await db.$queryRaw<{ j: string }[]>`
    select coalesce(json_agg(t), '[]')::text as j from (
      select id, name, company, unit, price, mrp, "taxPercent", scheme, composition, category,
             "imageUrl", "onRequest", stock, "nearestExpiry"
      from "Product" where "orgId" = ${orgId} and active
    ) t`;
  type Raw = Omit<CatalogProduct, "price" | "mrp" | "taxPercent"> & {
    price: number | string;
    mrp: number | string | null;
    taxPercent: number | string | null;
  };
  const raw = JSON.parse(rows[0]?.j ?? "[]") as Raw[];
  return raw.map((p) => ({
    id: p.id,
    name: p.name,
    company: p.company,
    unit: p.unit,
    price: Number(p.price),
    mrp: p.mrp != null ? Number(p.mrp) : null,
    taxPercent: p.taxPercent != null ? Number(p.taxPercent) : null,
    scheme: p.scheme,
    composition: p.composition,
    category: p.category,
    imageUrl: p.imageUrl,
    onRequest: p.onRequest,
    // Stored as UTC without a zone; JSON gives "2027-01-31T00:00:00".
    nearestExpiry: p.nearestExpiry != null ? new Date(`${p.nearestExpiry}Z`).toISOString() : null,
    stock: p.stock,
  }));
}

// One in-process copy per org, shared by every request. From the host, the
// full catalog read is very slow (minutes at times), so nobody ever waits on
// a refresh: after FRESH_MS the next caller still gets the copy already in
// memory while one background reload runs. Each finished copy is also written
// to disk, so after a restart or deploy the app starts from that file instead
// of making the first shoppers wait on a fresh read.
const FRESH_MS = 5 * 60_000;
const DISK_MAX_AGE_MS = 24 * 60 * 60_000;
type Entry = { at: number; value: readonly CatalogProduct[] | null; loading: Promise<readonly CatalogProduct[]> | null };
const sharedCatalog = new Map<string, Entry>();

const diskFile = (orgId: string) => path.join(os.tmpdir(), `jp-catalog-${orgId.replace(/[^a-z0-9]/gi, "")}.json`);

async function readDisk(orgId: string): Promise<{ at: number; value: CatalogProduct[] } | null> {
  try {
    const saved = JSON.parse(await fs.readFile(diskFile(orgId), "utf8")) as { at: number; value: CatalogProduct[] };
    return Array.isArray(saved.value) && Date.now() - saved.at < DISK_MAX_AGE_MS ? saved : null;
  } catch {
    return null;
  }
}

async function writeDisk(orgId: string, at: number, value: readonly CatalogProduct[]) {
  try {
    const file = diskFile(orgId);
    await fs.writeFile(`${file}.tmp`, JSON.stringify({ at, value }));
    await fs.rename(`${file}.tmp`, file);
  } catch {
    // Only a speed-up; the in-memory copy still works without it.
  }
}

function reload(orgId: string, entry: Entry): Promise<readonly CatalogProduct[]> {
  if (entry.loading) return entry.loading;
  const loading = loadActiveCatalog(orgId)
    .then((value) => {
      entry.value = value;
      entry.at = Date.now();
      void writeDisk(orgId, entry.at, value);
      return value;
    })
    .finally(() => {
      entry.loading = null;
    });
  entry.loading = loading;
  return loading;
}

export async function getActiveCatalog(orgId: string): Promise<readonly CatalogProduct[]> {
  let entry = sharedCatalog.get(orgId);
  if (!entry) {
    entry = { at: 0, value: null, loading: null };
    sharedCatalog.set(orgId, entry);
    const saved = await readDisk(orgId);
    if (saved && !entry.value) {
      entry.value = saved.value;
      entry.at = saved.at;
    }
  }
  if (!entry.value) return reload(orgId, entry);
  if (Date.now() - entry.at > FRESH_MS) reload(orgId, entry).catch(() => {});
  return entry.value;
}
