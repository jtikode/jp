import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth";
import { getSeriesSession } from "@/lib/seriesSession";
import { getClientIp } from "@/lib/requestInfo";
import { clearFailures, isLocked, loginLimits, recordFailure, TOO_MANY_ATTEMPTS } from "@/lib/loginLimiter";

const ORG_SLUG = "jptraders";
const loginSchema = z.object({ username: z.string().min(1).max(60), password: z.string().min(1).max(100) });

export async function POST(request: Request) {
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Username and password are required." }, { status: 400 });
  }
  const username = parsed.data.username.trim().toLowerCase();

  const limits = loginLimits("series", username, getClientIp(request));
  if (isLocked(limits)) {
    return NextResponse.json({ error: TOO_MANY_ATTEMPTS }, { status: 429 });
  }

  const org = await db.organization.findUnique({ where: { slug: ORG_SLUG } });
  const login = org?.active
    ? await db.seriesLogin.findUnique({ where: { orgId_username: { orgId: org.id, username } } })
    : null;

  if (!login || !login.active || !(await verifyPassword(parsed.data.password, login.passwordHash))) {
    recordFailure(limits);
    return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  }
  clearFailures(limits[0].key);

  await db.seriesLogin.update({ where: { id: login.id }, data: { lastLoginAt: new Date() } });

  const session = await getSeriesSession();
  session.loginId = login.id;
  session.orgId = login.orgId;
  await session.save();

  return NextResponse.json({ ok: true });
}
