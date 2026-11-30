"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { assertRole } from "@/lib/permissions";
import { hashPassword } from "@/lib/auth";
import { changeEmployeePasswordSchema } from "@/lib/validators";

// Admin-only management of the series-wise outstanding logins.

export interface SeriesActionResult {
  ok: boolean;
  error?: string;
}

const PAGE = "/team/admin/series-logins";

const seriesSchema = z
  .array(z.string().regex(/^[A-Z]{1,10}$/))
  .min(1, "Tick at least one series.")
  .max(30);

const createSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,40}$/, "Username: 3 or more letters or numbers, no spaces."),
  password: changeEmployeePasswordSchema.shape.password,
  series: seriesSchema,
});

export async function createSeriesLogin(input: z.input<typeof createSchema>): Promise<SeriesActionResult> {
  const session = await assertRole(["ADMIN"]);
  const db = getOrgScopedDb(session.orgId);

  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  const { name, username, password, series } = parsed.data;

  if (await db.seriesLogin.findFirst({ where: { username } })) {
    return { ok: false, error: "That username is already taken." };
  }

  await db.seriesLogin.create({
    data: { orgId: session.orgId, name, username, passwordHash: await hashPassword(password), series: [...new Set(series)] },
  });

  revalidatePath(PAGE);
  return { ok: true };
}

export async function setSeriesLoginSeries(id: string, series: string[]): Promise<SeriesActionResult> {
  const session = await assertRole(["ADMIN"]);
  const parsed = seriesSchema.safeParse(series);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid series." };

  const res = await getOrgScopedDb(session.orgId).seriesLogin.updateMany({
    where: { id },
    data: { series: [...new Set(parsed.data)] },
  });
  revalidatePath(PAGE);
  return res.count ? { ok: true } : { ok: false, error: "Login not found." };
}

export async function changeSeriesLoginPassword(id: string, newPassword: string): Promise<SeriesActionResult> {
  const session = await assertRole(["ADMIN"]);
  const parsed = changeEmployeePasswordSchema.safeParse({ password: newPassword });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid password." };

  const res = await getOrgScopedDb(session.orgId).seriesLogin.updateMany({
    where: { id },
    data: { passwordHash: await hashPassword(parsed.data.password) },
  });
  revalidatePath(PAGE);
  return res.count ? { ok: true } : { ok: false, error: "Login not found." };
}

export async function toggleSeriesLoginActive(id: string, active: boolean): Promise<void> {
  const session = await assertRole(["ADMIN"]);
  await getOrgScopedDb(session.orgId).seriesLogin.updateMany({ where: { id }, data: { active } });
  revalidatePath(PAGE);
}

export async function deleteSeriesLogin(id: string): Promise<SeriesActionResult> {
  const session = await assertRole(["ADMIN"]);
  const res = await getOrgScopedDb(session.orgId).seriesLogin.deleteMany({ where: { id } });
  revalidatePath(PAGE);
  return res.count ? { ok: true } : { ok: false, error: "Login not found." };
}
