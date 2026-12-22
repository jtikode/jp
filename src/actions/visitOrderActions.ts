"use server";

import { revalidatePath } from "next/cache";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { assertRole } from "@/lib/permissions";

/**
 * The order a route is visited in. Two places hold it: RouteStore.visitSequence
 * (what the salesman's "today's visit order" list reads) and, for a store's own
 * route, Store.visitSequence. This keeps both in step.
 *
 * The outstanding page lists only the parties that owe money, so a salesman
 * moves a party past its visible neighbour. The party is placed right before or
 * after that neighbour in the full route order (zero-dues shops stay where they
 * are relative to everyone else), then the whole route is renumbered 1..n.
 */
export async function moveInVisitOrder(
  routeId: string,
  storeId: string,
  neighbourId: string,
  placement: "before" | "after",
): Promise<void> {
  const session = await assertRole(["SALESMAN", "ADMIN"]);
  const db = getOrgScopedDb(session.orgId);

  // A salesman arranges only his own routes. Admin can arrange any.
  if (session.role === "SALESMAN") {
    const mine = await db.routeAssignment.findFirst({
      where: { userId: session.userId, routeId },
      select: { id: true },
    });
    if (!mine) throw new Error("Not authorized.");
  }
  if (storeId === neighbourId) return;

  const [direct, listed] = await Promise.all([
    db.store.findMany({ where: { routeId }, select: { id: true, name: true, visitSequence: true } }),
    db.routeStore.findMany({
      where: { routeId },
      select: { id: true, storeId: true, visitSequence: true, store: { select: { name: true, visitSequence: true } } },
    }),
  ]);

  // Every store on the route, with the sequence it effectively has today.
  type Entry = { storeId: string; name: string; seq: number | null; listedId: string | null; listedSeq: number | null; primary: boolean; primarySeq: number | null };
  const byId = new Map<string, Entry>();
  for (const s of direct) {
    byId.set(s.id, { storeId: s.id, name: s.name, seq: s.visitSequence, listedId: null, listedSeq: null, primary: true, primarySeq: s.visitSequence });
  }
  for (const r of listed) {
    const e = byId.get(r.storeId);
    if (e) {
      e.listedId = r.id;
      e.listedSeq = r.visitSequence;
      e.seq = r.visitSequence ?? e.seq;
    } else {
      byId.set(r.storeId, {
        storeId: r.storeId,
        name: r.store.name,
        seq: r.visitSequence ?? r.store.visitSequence,
        listedId: r.id,
        listedSeq: r.visitSequence,
        primary: false,
        primarySeq: null,
      });
    }
  }
  if (!byId.has(storeId) || !byId.has(neighbourId)) return;

  const ordered = [...byId.values()].sort((a, b) => {
    if (a.seq === null && b.seq !== null) return 1;
    if (b.seq === null && a.seq !== null) return -1;
    if (a.seq !== null && b.seq !== null && a.seq !== b.seq) return a.seq - b.seq;
    return a.name.localeCompare(b.name);
  });

  const moving = ordered.splice(
    ordered.findIndex((e) => e.storeId === storeId),
    1,
  )[0];
  const at = ordered.findIndex((e) => e.storeId === neighbourId);
  ordered.splice(placement === "before" ? at : at + 1, 0, moving);

  // Write only what changed, so a single arrow tap is two or three rows, not the whole route.
  const writes: Array<() => Promise<unknown>> = [];
  ordered.forEach((e, i) => {
    const next = i + 1;
    // A store's visit-list row is changed only if it already has one; this never adds a shop to the list.
    if (e.listedId && e.listedSeq !== next) {
      writes.push(() => db.routeStore.update({ where: { id: e.listedId! }, data: { visitSequence: next } }));
    }
    if (e.primary && e.primarySeq !== next) {
      writes.push(() => db.store.update({ where: { id: e.storeId }, data: { visitSequence: next } }));
    }
  });
  for (let i = 0; i < writes.length; i += 25) {
    await Promise.all(writes.slice(i, i + 25).map((w) => w()));
  }

  revalidatePath(`/team/outstanding/${routeId}`);
  revalidatePath(`/team/salesman/routes/${routeId}`);
  revalidatePath("/team/admin/stores");
}
