import { NextResponse, type NextRequest } from "next/server";
import { getIronSession } from "iron-session";
import type { SessionData } from "@/lib/session";
import type { RetailerSessionData } from "@/lib/retailerSession";
import { ROLE_HOME } from "@/lib/roleHome";

const sessionOptions = {
  password: process.env.SESSION_SECRET as string,
  cookieName: "jpt_session",
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax" as const,
    maxAge: 60 * 60 * 24 * 90,
  },
};

// Separate cookie from the employee session so a retailer and an employee
// can be logged in on the same device without colliding.
const retailerSessionOptions = {
  password: process.env.SESSION_SECRET as string,
  cookieName: "jpt_retailer_session",
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax" as const,
    maxAge: 60 * 60 * 24 * 90,
  },
};

const ROLE_PREFIX: Record<string, string> = {
  "/team/salesman": "SALESMAN",
  "/team/telecaller": "TELECALLER",
  "/team/warehouse": "WAREHOUSE",
  "/team/admin": "ADMIN",
};

// Team pages that don't require a staff session to reach.
const TEAM_PUBLIC_PATHS = ["/team/login", "/team/signup"];

// Staff pages shared by every role: any signed-in employee may open them.
const TEAM_SHARED_PREFIXES = ["/team/outstanding", "/team/board", "/team/followups", "/team/order"];

// Public shop pages — no retailer session required to reach these. /shop/p/ is
// the product page that gets shared as a link.
const SHOP_PUBLIC_PATHS = ["/shop/login", "/shop/register", "/shop/p/"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // cipla.jpkop.in serves the Cipla OTC booking portal: its root, /login and
  // /orders map onto the /cipla pages. Everything else (api, _next, assets)
  // is outside the matcher and goes through untouched.
  const host = request.headers.get("host") ?? "";
  if (host.startsWith("cipla.")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/cipla" : `/cipla${pathname}`;
    return NextResponse.rewrite(url);
  }

  // cnf.jpkop.in is the distributor ordering portal, same rewrite pattern.
  if (host.startsWith("cnf.")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/cnf" : `/cnf${pathname}`;
    return NextResponse.rewrite(url);
  }

  if (pathname.startsWith("/shop")) {
    if (SHOP_PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
      return NextResponse.next();
    }

    const response = NextResponse.next();
    const retailerSession = await getIronSession<RetailerSessionData>(
      request,
      response,
      retailerSessionOptions,
    );

    if (!retailerSession.storeId || !retailerSession.orgId) {
      const loginUrl = new URL("/shop/login", request.url);
      return NextResponse.redirect(loginUrl);
    }

    return response;
  }

  if (TEAM_PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const matchedPrefix = Object.keys(ROLE_PREFIX).find((prefix) =>
    pathname.startsWith(prefix),
  );
  const isShared = TEAM_SHARED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!matchedPrefix && !isShared) {
    return NextResponse.next();
  }

  const response = NextResponse.next();
  const session = await getIronSession<SessionData>(
    request,
    response,
    sessionOptions,
  );

  if (!session.userId || !session.orgId || !session.role) {
    const loginUrl = new URL("/team/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  if (matchedPrefix && session.role !== ROLE_PREFIX[matchedPrefix]) {
    const homeUrl = new URL(ROLE_HOME[session.role], request.url);
    return NextResponse.redirect(homeUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/team/:path*",
    "/shop/:path*",
    "/",
    "/login",
    "/orders",
  ],
};
