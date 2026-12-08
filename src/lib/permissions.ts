import { cache } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { ROLE_HOME } from "@/lib/roleHome";
import type { Role } from "@/generated/prisma/client";

export { ROLE_HOME };

// The cookie lasts 90 days, so a deactivated or re-assigned employee has to be
// caught here rather than at sign-in.
const isStillAllowed = cache(async (userId: string, orgId: string, role: Role) => {
  const user = await db.user.findFirst({ where: { id: userId, orgId, role, active: true }, select: { id: true } });
  return user !== null;
});

/** For use inside Server Actions: throws instead of redirecting. */
export async function assertRole(allowed: Role[]) {
  const session = await getSession();

  if (!session.userId || !session.orgId || !session.role || !allowed.includes(session.role)) {
    throw new Error("Not authorized.");
  }
  if (!(await isStillAllowed(session.userId, session.orgId, session.role))) {
    throw new Error("Not authorized.");
  }

  return session as Required<typeof session>;
}

export async function requireRole(allowed: Role[]) {
  const session = await getSession();

  // A session from before multi-tenancy shipped carries no orgId — treat it
  // the same as logged-out rather than letting an unscoped query happen.
  if (!session.userId || !session.orgId || !session.role) {
    redirect("/team/login");
  }
  if (!(await isStillAllowed(session.userId, session.orgId, session.role))) {
    redirect("/team/login");
  }

  if (!allowed.includes(session.role)) {
    redirect(ROLE_HOME[session.role]);
  }

  return session as Required<typeof session>;
}
