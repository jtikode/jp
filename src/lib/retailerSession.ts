import { getIronSession, unsealData, sealData, type IronSession } from "iron-session";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";

export interface RetailerSessionData {
  storeId?: string;
  orgId?: string;
  storeName?: string;
  // Set only while an admin or salesman is taking an order on a retailer's
  // behalf from the team area; a real retailer login never carries these.
  bookedBy?: string;
  bookedByRole?: string;
  bookedByUserId?: string;
  bookedAt?: number;
}

const BOOKING_TTL_MS = 4 * 60 * 60 * 1000;

/** A booking session is only good while the employee behind it still may book. */
async function isBookingStillAllowed(data: RetailerSessionData): Promise<boolean> {
  if (!data.bookedByUserId || !data.bookedAt || !data.storeId || !data.orgId) return false;
  if (Date.now() - data.bookedAt > BOOKING_TTL_MS) return false;
  const [user, store] = await Promise.all([
    db.user.findFirst({
      where: { id: data.bookedByUserId, orgId: data.orgId, active: true },
      select: { role: true, canOrderRetail: true, canOrderDistributor: true },
    }),
    db.store.findFirst({ where: { id: data.storeId, orgId: data.orgId }, select: { distributorRatePercent: true } }),
  ]);
  if (!user || !store) return false;
  if (user.role === "ADMIN") return true;
  if (user.role !== "SALESMAN") return false;
  return Number(store.distributorRatePercent ?? 0) > 0 ? user.canOrderDistributor : user.canOrderRetail;
}

const retailerSessionOptions = {
  password: process.env.SESSION_SECRET as string,
  // Distinct cookie from the employee session (jpt_session) so a retailer
  // and an employee can be logged in on the same device without colliding.
  cookieName: "jpt_retailer_session",
  // Without this, iron-session's own inner expiry (14 days) ended the login
  // long before the 90-day cookie below.
  ttl: 60 * 60 * 24 * 90,
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax" as const,
    // Without an explicit maxAge this becomes a browser-session cookie,
    // which mobile browsers/PWAs can drop far more eagerly than desktop
    // (backgrounding the app, low memory, etc.) — retailers were getting
    // logged out unexpectedly. 90 days keeps them signed in like a normal
    // shopping app; logging out is still just a tap away.
    maxAge: 60 * 60 * 24 * 90 - 60,
  },
};

const MOBILE_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 90;

/** Long-lived signed token the native app stores instead of a browser cookie. */
export async function issueMobileToken(data: Required<Pick<RetailerSessionData, "storeId" | "orgId" | "storeName">>): Promise<string> {
  return sealData(data, { password: process.env.SESSION_SECRET as string, ttl: MOBILE_TOKEN_TTL_SECONDS });
}

export async function getRetailerSession(): Promise<IronSession<RetailerSessionData>> {
  // The native app authenticates with "Authorization: Bearer <token>" instead
  // of the cookie. Everything downstream (server actions, lib functions) reads
  // the session through this one function, so they work unchanged for both.
  const bearer = (await headers()).get("authorization");
  if (bearer?.startsWith("Bearer ")) {
    let data: RetailerSessionData = {};
    try {
      data = await unsealData<RetailerSessionData>(bearer.slice(7), {
        password: process.env.SESSION_SECRET as string,
        ttl: MOBILE_TOKEN_TTL_SECONDS,
      });
    } catch {
      // Invalid or expired token: fall through as an anonymous session.
    }
    const noop = async () => {};
    return Object.assign(data, { save: noop, destroy: noop, updateConfig: () => {} }) as unknown as IronSession<RetailerSessionData>;
  }

  const cookieStore = await cookies();
  const session = await getIronSession<RetailerSessionData>(cookieStore, retailerSessionOptions);
  if (session.bookedBy && !(await isBookingStillAllowed(session))) {
    // Treated as signed out. The shop fields are cleared for this request only.
    delete session.storeId;
    delete session.orgId;
    delete session.storeName;
  }
  return session;
}
