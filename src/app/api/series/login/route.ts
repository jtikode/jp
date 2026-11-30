import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth";
import { getSeriesSession } from "@/lib/seriesSession";
import { getClientIp } from "@/lib/requestInfo";

const ORG_SLUG = "jptraders";
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

// These logins go to people outside the staff, so repeated wrong passwords lock
// that username (from that address) for a while. Kept in memory: a restart
// clears it, which is acceptable for slowing down guessing.
const failures = new Map<string, { count: number; until: number }>();

const loginSchema = z.object({ username: z.string().min(1).max(60), password: z.string().min(1).max(100) });

export async function POST(request: Request) {
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Username and password are required." }, { status: 400 });
  }
  const username = parsed.data.username.trim().toLowerCase();

  const key = `${username}|${getClientIp(request) ?? "?"}`;
  const now = Date.now();
  const seen = failures.get(key);
  if (seen && seen.until > now && seen.count >= MAX_FAILURES) {
    return NextResponse.json({ error: "Too many wrong attempts. Try again after 15 minutes." }, { status: 429 });
  }

  const org = await db.organization.findUnique({ where: { slug: ORG_SLUG } });
  const login = org?.active
    ? await db.seriesLogin.findUnique({ where: { orgId_username: { orgId: org.id, username } } })
    : null;

  if (!login || !login.active || !(await verifyPassword(parsed.data.password, login.passwordHash))) {
    failures.set(key, { count: seen && seen.until > now ? seen.count + 1 : 1, until: now + LOCK_MS });
    return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  }
  failures.delete(key);

  await db.seriesLogin.update({ where: { id: login.id }, data: { lastLoginAt: new Date() } });

  const session = await getSeriesSession();
  session.loginId = login.id;
  session.orgId = login.orgId;
  await session.save();

  return NextResponse.json({ ok: true });
}
