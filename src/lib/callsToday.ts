import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { getStartOfIstDayUtc, getEndOfIstDayUtc } from "@/lib/istTime";

/** Shops already logged as called today, by any telecaller, so nobody rings twice. */
export async function getCalledToday(orgId: string): Promise<Set<string>> {
  const now = new Date();
  const logs = await getOrgScopedDb(orgId).telecallerLog.findMany({
    where: { contactDate: { gte: getStartOfIstDayUtc(now), lte: getEndOfIstDayUtc(now) } },
    select: { storeId: true },
  });
  return new Set(logs.map((l) => l.storeId));
}
