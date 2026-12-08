import { redirect } from "next/navigation";
import { getRetailerSession } from "@/lib/retailerSession";

/** For use inside Server Actions: throws instead of redirecting. */
export async function assertStoreSession() {
  const session = await getRetailerSession();

  if (!session.storeId || !session.orgId) {
    throw new Error("Not authorized.");
  }

  return session as Required<typeof session>;
}

/** For things only the shop itself may do, not staff booking on its behalf. */
export async function assertOwnStoreSession() {
  const session = await assertStoreSession();
  if (session.bookedBy) {
    throw new Error("Only the shop can do this, not a staff booking session.");
  }
  return session;
}

export async function requireStoreSession() {
  const session = await getRetailerSession();

  if (!session.storeId || !session.orgId) {
    redirect("/shop/login");
  }

  return session as Required<typeof session>;
}
