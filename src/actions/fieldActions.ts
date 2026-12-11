"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { assertRole } from "@/lib/permissions";
import { istDateKey } from "@/lib/followUp";

const id = z.string().regex(/^[a-z0-9]{10,40}$/i);

export interface VisitMarkResult {
  ok: boolean;
  error?: string;
  /** ISO time the visit was recorded. */
  at?: string;
}

const visitSchema = z.object({
  storeId: id,
  outcome: z.enum(["MET", "NOT_MET"]),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracy: z.number().min(0).max(100_000).optional(),
  note: z.string().trim().max(300).optional(),
});

/**
 * One tap on the salesman's Home screen: "I visited this party", or "I came
 * but the person was not there" (which must carry the phone's position, so the
 * office can see the visit really happened).
 */
export async function markPartyVisit(input: z.input<typeof visitSchema>): Promise<VisitMarkResult> {
  const me = await assertRole(["SALESMAN"]);
  const parsed = visitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something is wrong with this visit. Try again." };
  const d = parsed.data;
  if (d.outcome === "NOT_MET" && (d.latitude == null || d.longitude == null)) {
    return { ok: false, error: "Location is needed to mark 'person not met'. Switch on location and try again." };
  }

  const db = getOrgScopedDb(me.orgId);
  const [store, routes, user] = await Promise.all([
    db.store.findFirst({ where: { id: d.storeId }, select: { id: true, routeId: true } }),
    db.routeAssignment.findMany({ where: { userId: me.userId }, select: { routeId: true } }),
    db.user.findFirst({ where: { id: me.userId }, select: { name: true } }),
  ]);
  if (!store) return { ok: false, error: "Party not found." };
  const myRoutes = new Set(routes.map((r) => r.routeId));
  let routeId = store.routeId && myRoutes.has(store.routeId) ? store.routeId : null;
  if (!routeId) {
    const listed = await db.routeStore.findFirst({ where: { storeId: store.id, routeId: { in: [...myRoutes] } }, select: { routeId: true } });
    routeId = listed?.routeId ?? null;
  }
  if (!routeId) return { ok: false, error: "This party is not on one of your routes." };

  // A double tap or a slow-network retry must not count twice.
  const repeat = await db.partyVisitMark.findFirst({
    where: { userId: me.userId, storeId: store.id, outcome: d.outcome, createdAt: { gte: new Date(Date.now() - 2 * 60_000) } },
    select: { createdAt: true },
  });
  if (repeat) return { ok: true, at: repeat.createdAt.toISOString() };

  const row = await db.partyVisitMark.create({
    data: {
      orgId: me.orgId,
      storeId: store.id,
      routeId,
      userId: me.userId,
      userName: user?.name ?? "Salesman",
      outcome: d.outcome,
      latitude: d.latitude ?? null,
      longitude: d.longitude ?? null,
      accuracy: d.accuracy ?? null,
      note: d.note || null,
    },
    select: { createdAt: true },
  });
  revalidatePath("/team/salesman/performance");
  revalidatePath("/team/admin/field-activity");
  return { ok: true, at: row.createdAt.toISOString() };
}

const dayKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "Pick a valid date.");

const reminderSchema = z.object({
  storeId: id,
  kind: z.enum(["PAYMENT", "ORDER", "ISSUE"]),
  handler: z.enum(["SELF", "OFFICE"]),
  dueDate: dayKey,
  note: z.string().trim().min(1, "Write a short note.").max(500, "Keep the note under 500 letters."),
});

export interface ReminderInfo {
  id: string;
  kind: "PAYMENT" | "ORDER" | "ISSUE";
  handler: "SELF" | "OFFICE";
  /** yyyy-mm-dd */
  dueDate: string;
  note: string;
}

/** Leaves a follow-up for a party: for the salesman himself or for the office, on a date. */
export async function addPartyReminder(input: z.input<typeof reminderSchema>): Promise<{ ok: boolean; error?: string; reminder?: ReminderInfo }> {
  const me = await assertRole(["SALESMAN", "ADMIN"]);
  const parsed = reminderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the details." };
  const d = parsed.data;
  if (d.dueDate < istDateKey()) return { ok: false, error: "The date cannot be in the past." };

  const db = getOrgScopedDb(me.orgId);
  const [store, user] = await Promise.all([
    db.store.findFirst({ where: { id: d.storeId }, select: { id: true } }),
    db.user.findFirst({ where: { id: me.userId }, select: { name: true } }),
  ]);
  if (!store) return { ok: false, error: "Party not found." };

  const row = await db.partyReminder.create({
    data: {
      orgId: me.orgId,
      storeId: store.id,
      userId: me.userId,
      userName: user?.name ?? "Staff",
      kind: d.kind,
      handler: d.handler,
      dueDate: new Date(`${d.dueDate}T00:00:00Z`),
      note: d.note,
    },
    select: { id: true },
  });
  revalidatePath("/team/salesman/performance");
  revalidatePath("/team/admin/field-activity");
  return { ok: true, reminder: { id: row.id, kind: d.kind, handler: d.handler, dueDate: d.dueDate, note: d.note } };
}

/** Marks a follow-up done. A salesman can close his own; the office can close any. */
export async function completeReminder(reminderId: string, doneNote?: string): Promise<{ ok: boolean; error?: string }> {
  const me = await assertRole(["SALESMAN", "ADMIN"]);
  if (!id.safeParse(reminderId).success) return { ok: false, error: "Not found." };
  const db = getOrgScopedDb(me.orgId);
  const [r, user] = await Promise.all([
    db.partyReminder.findFirst({ where: { id: reminderId }, select: { id: true, userId: true, status: true } }),
    db.user.findFirst({ where: { id: me.userId }, select: { name: true } }),
  ]);
  if (!r) return { ok: false, error: "Not found." };
  if (me.role !== "ADMIN" && r.userId !== me.userId) return { ok: false, error: "You can only close your own follow-ups." };
  if (r.status === "DONE") return { ok: true };
  await db.partyReminder.update({
    where: { id: r.id },
    data: { status: "DONE", doneAt: new Date(), doneByName: user?.name ?? "Staff", doneNote: doneNote?.trim().slice(0, 300) || null },
  });
  revalidatePath("/team/salesman/performance");
  revalidatePath("/team/admin/field-activity");
  return { ok: true };
}

export interface DueReminder extends ReminderInfo {
  storeId: string;
  storeName: string;
  overdue: boolean;
}

/** The salesman's own open follow-ups that are due today or earlier. */
export async function getMyDueReminders(): Promise<DueReminder[]> {
  const me = await assertRole(["SALESMAN"]);
  const db = getOrgScopedDb(me.orgId);
  const today = istDateKey();
  const rows = await db.partyReminder.findMany({
    where: { userId: me.userId, status: "OPEN", handler: "SELF", dueDate: { lte: new Date(`${today}T00:00:00Z`) } },
    orderBy: { dueDate: "asc" },
    take: 50,
    select: { id: true, kind: true, handler: true, dueDate: true, note: true, store: { select: { id: true, name: true } } },
  });
  return rows.map((r) => {
    const key = r.dueDate.toISOString().slice(0, 10);
    return {
      id: r.id,
      kind: r.kind as DueReminder["kind"],
      handler: r.handler as DueReminder["handler"],
      dueDate: key,
      note: r.note,
      storeId: r.store.id,
      storeName: r.store.name.replace(/\s+/g, " ").trim(),
      overdue: key < today,
    };
  });
}
