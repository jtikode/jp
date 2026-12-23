"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { assertRole } from "@/lib/permissions";
import { addDaysToKey, counterResult, istDateKey } from "@/lib/followUp";

const dayKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date.")
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "Pick a valid date.");

const schema = z.object({
  storeId: z.string().min(1).max(60),
  step: z.enum(["VISIT", "WHATSAPP", "CALL", "OWNER", "NOTE"]),
  outcome: z.enum(["PROMISED", "PAYMENT_RECEIVED", "SENT", "SPOKE", "NO_ANSWER", "DISPUTE", "NOTE"]),
  note: z.string().trim().max(500, "Keep the note under 500 letters.").optional(),
  promisedDate: dayKey.optional(),
  amount: z.number().positive("Amount must be more than zero.").max(100_000_000).optional(),
  nextFollowUp: dayKey.optional(),
});

export type AddFollowUpInput = z.input<typeof schema>;

/**
 * Adds one follow-up to a party's history. Entries are never edited or removed;
 * a mistake is corrected by adding another. Warehouse staff can only read.
 */
export async function addFollowUp(input: AddFollowUpInput): Promise<{ ok: boolean; error?: string }> {
  const session = await assertRole(["ADMIN", "SALESMAN", "TELECALLER"]);
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the details." };
  const data = parsed.data;

  const db = getOrgScopedDb(session.orgId);
  const [user, store] = await Promise.all([
    db.user.findFirst({ where: { id: session.userId, active: true }, select: { name: true, role: true } }),
    db.store.findFirst({ where: { id: data.storeId }, select: { id: true } }),
  ]);
  if (!user || user.role === "WAREHOUSE") return { ok: false, error: "This login cannot add updates." };
  if (!store) return { ok: false, error: "Shop not found." };
  if (data.step === "OWNER" && user.role !== "ADMIN") return { ok: false, error: "Only an admin can record an owner follow-up." };

  const today = istDateKey();
  if (data.outcome === "PROMISED" && !data.promisedDate) return { ok: false, error: "Enter the date they promised to pay." };
  if (data.outcome === "PROMISED" && data.promisedDate! < today) return { ok: false, error: "The promised date cannot be in the past." };
  if (data.nextFollowUp && data.nextFollowUp < today) return { ok: false, error: "The next follow-up date cannot be in the past." };
  if ((data.outcome === "NOTE" || data.step === "NOTE") && !data.note) return { ok: false, error: "Write the note." };

  // A double tap or a retry on a slow connection must not add the same update twice.
  const repeat = await db.paymentFollowUp.findFirst({
    where: {
      storeId: data.storeId,
      userId: session.userId,
      step: data.step,
      outcome: data.outcome,
      note: data.note || null,
      createdAt: { gte: new Date(Date.now() - 60_000) },
    },
    select: { id: true },
  });
  if (repeat) return { ok: true };

  const balance = await db.ledgerEntry.aggregate({ where: { storeId: data.storeId }, _sum: { outstandingAmount: true } });
  const asDate = (v?: string) => (v ? new Date(`${v}T00:00:00Z`) : null);

  await db.paymentFollowUp.create({
    data: {
      orgId: session.orgId,
      storeId: data.storeId,
      userId: session.userId,
      userName: user.name,
      userRole: user.role,
      step: data.step,
      outcome: data.outcome,
      note: data.note || null,
      promisedDate: data.outcome === "PROMISED" ? asDate(data.promisedDate) : null,
      amount: data.outcome === "PROMISED" || data.outcome === "PAYMENT_RECEIVED" ? (data.amount ?? null) : null,
      // While a promise is open the promised date is the next follow-up.
      nextFollowUp: data.outcome === "PROMISED" ? null : asDate(data.nextFollowUp),
      balanceAtEntry: balance._sum.outstandingAmount ?? 0,
    },
  });

  revalidatePath("/team/followups");
  revalidatePath(`/team/outstanding/party/${data.storeId}`);
  revalidatePath(`/team/admin/outstanding/${data.storeId}`);
  revalidatePath(`/team/telecaller/stores/${data.storeId}`);
  revalidatePath(`/team/salesman/stores/${data.storeId}/visit`);
  revalidatePath("/team/admin/dashboard");
  return { ok: true };
}

const counterSchema = z
  .object({
    storeId: z.string().min(1).max(60),
    payment: z.enum(["PAYMENT_RECEIVED", "PAY_ONLINE"]).nullable(),
    order: z.enum(["ORDER_YES", "ORDER_NO"]).nullable(),
    notMet: z.boolean(),
  })
  .refine((v) => (v.notMet ? !v.payment && !v.order : v.payment || v.order), "Choose what happened.");

/** Saves the ticks from the admin's salesman follow-up screen into the party's history. */
export async function saveCounterFollowUp(input: z.input<typeof counterSchema>): Promise<{ ok: boolean; error?: string }> {
  const session = await assertRole(["ADMIN"]);
  const parsed = counterSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the choices." };
  const { storeId, payment, order, notMet } = parsed.data;

  const db = getOrgScopedDb(session.orgId);
  const [user, store] = await Promise.all([
    db.user.findFirst({ where: { id: session.userId, active: true }, select: { name: true, role: true } }),
    db.store.findFirst({ where: { id: storeId }, select: { id: true } }),
  ]);
  if (!user) return { ok: false, error: "This login cannot add updates." };
  if (!store) return { ok: false, error: "Shop not found." };

  // A double tap or a retry on a slow connection must not add the same answer twice.
  const recent = await db.paymentFollowUp.findMany({
    where: { storeId, userId: session.userId, createdAt: { gte: new Date(Date.now() - 60_000) } },
    select: { step: true, outcome: true, createdAt: true },
  });
  const saved = counterResult(recent);
  if (saved.payment === payment && saved.order === order && saved.notMet === notMet) return { ok: true };

  const balance = await db.ledgerEntry.aggregate({ where: { storeId }, _sum: { outstandingAmount: true } });
  const createdAt = new Date();
  const tomorrow = new Date(`${addDaysToKey(istDateKey(createdAt), 1)}T00:00:00Z`);
  const answers = [
    ...(notMet ? [{ step: "OWNER", outcome: "NO_ANSWER" }] : []),
    ...(payment ? [{ step: "OWNER", outcome: payment }] : []),
    ...(order ? [{ step: "ORDER", outcome: order }] : []),
  ];

  await db.paymentFollowUp.createMany({
    data: answers.map((a) => ({
      ...a,
      orgId: session.orgId,
      storeId,
      userId: session.userId,
      userName: user.name,
      userRole: user.role,
      // Money promised online is checked the next day.
      nextFollowUp: a.outcome === "PAY_ONLINE" ? tomorrow : null,
      balanceAtEntry: balance._sum.outstandingAmount ?? 0,
      createdAt,
    })),
  });

  revalidatePath("/team/admin/salesman-followup");
  revalidatePath("/team/followups");
  revalidatePath(`/team/outstanding/party/${storeId}`);
  revalidatePath(`/team/admin/outstanding/${storeId}`);
  revalidatePath("/team/admin/dashboard");
  return { ok: true };
}
