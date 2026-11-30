import { getIronSession, type IronSession } from "iron-session";
import { cookies } from "next/headers";

// A series login is not an employee. It has its own cookie, so it can never
// pass a staff (jpt_session) or shop check anywhere else in the app. The cookie
// only says who signed in: which series they may see is read from the database
// on every request.
export interface SeriesSessionData {
  loginId?: string;
  orgId?: string;
}

const sessionOptions = {
  password: process.env.SESSION_SECRET as string,
  cookieName: "jpt_series_session",
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax" as const,
    maxAge: 60 * 60 * 24 * 30,
  },
};

export async function getSeriesSession(): Promise<IronSession<SeriesSessionData>> {
  const cookieStore = await cookies();
  return getIronSession<SeriesSessionData>(cookieStore, sessionOptions);
}
