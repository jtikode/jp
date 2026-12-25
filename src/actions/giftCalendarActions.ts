"use server";

import { revalidatePath } from "next/cache";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { assertRole } from "@/lib/permissions";

type Result = { ok: boolean; error?: string };

function refresh() {
  revalidatePath("/team/salesman/gift-calendars");
  revalidatePath("/team/admin/gift-calendars");
  revalidatePath("/team/salesman/dashboard");
}

/** The gift, if this person may work on it: their route, or a route with no salesman. */
async function findGift(giftId: string) {
  const session = await assertRole(["SALESMAN", "ADMIN"]);
  const db = getOrgScopedDb(session.orgId);
  const gift = await db.calendarGift.findUnique({
    where: { id: giftId },
    select: { id: true, oldPhone: true, store: { select: { id: true, routeId: true, phone: true, orderGiverWhatsapp: true } } },
  });
  if (!gift) return null;
  if (session.role === "SALESMAN" && gift.store.routeId) {
    const on = await db.routeAssignment.findMany({
      where: { routeId: gift.store.routeId, user: { role: "SALESMAN" } },
      select: { userId: true },
    });
    if (on.length > 0 && !on.some((a) => a.userId === session.userId)) return null;
  }
  return { session, db, gift };
}

export async function setCalendarGiven(giftId: string, given: boolean): Promise<Result> {
  const found = await findGift(String(giftId));
  if (!found) return { ok: false, error: "This shop is not on your routes." };
  const { session, db, gift } = found;
  await db.calendarGift.update({
    where: { id: gift.id },
    data: given
      ? { givenAt: new Date(), givenById: session.userId as string, givenByName: session.name ?? "" }
      : { givenAt: null, givenById: null, givenByName: null },
  });
  refresh();
  return { ok: true };
}

export async function changeCalendarNumber(giftId: string, input: string): Promise<Result> {
  const digits = String(input).replace(/\D/g, "");
  const phone = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.replace(/^0/, "");
  if (!/^[6-9]\d{9}$/.test(phone)) return { ok: false, error: "Enter a 10 digit mobile number." };

  const found = await findGift(String(giftId));
  if (!found) return { ok: false, error: "This shop is not on your routes." };
  const { db, gift } = found;
  const old = gift.store.phone;
  const sameAsOld = !!old && gift.store.orderGiverWhatsapp === old;
  await db.store.update({
    where: { id: gift.store.id },
    data: { phone, ...(sameAsOld ? { orderGiverWhatsapp: phone } : {}) },
  });
  // Keep the first number that was replaced, so a wrong change can be undone.
  if (old && old !== phone && !gift.oldPhone) {
    await db.calendarGift.update({ where: { id: gift.id }, data: { oldPhone: old } });
  }
  refresh();
  return { ok: true };
}
