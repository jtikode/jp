import { getIronSession, type IronSession } from "iron-session";
import { cookies } from "next/headers";
import type { Role } from "@/generated/prisma/client";

export interface SessionData {
  userId?: string;
  orgId?: string;
  role?: Role;
  name?: string;
}

const STAFF_SESSION_SECONDS = 60 * 60 * 24 * 400;

const sessionOptions = {
  password: process.env.SESSION_SECRET as string,
  cookieName: "jpt_session",
  // iron-session stamps its own expiry inside the cookie (14 days unless set).
  // That inner expiry, not maxAge, was what logged staff out every two weeks.
  // Both now last 400 days (the most browsers keep a cookie), and the app
  // refreshes them daily, so staff stay signed in until they press Log out.
  ttl: STAFF_SESSION_SECONDS,
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax" as const,
    // See retailerSession.ts — without this, mobile browsers can drop the
    // session cookie far sooner than intended, logging staff out unexpectedly.
    maxAge: STAFF_SESSION_SECONDS - 60,
  },
};

export async function getSession(): Promise<IronSession<SessionData>> {
  const cookieStore = await cookies();
  return getIronSession<SessionData>(cookieStore, sessionOptions);
}
