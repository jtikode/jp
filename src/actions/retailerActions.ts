"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { assertRole } from "@/lib/permissions";
import { toWhatsAppNumber } from "@/lib/waLink";
import type { ActionResult } from "@/actions/employeeActions";

const addRetailerSchema = z.object({
  name: z.string().trim().min(2, "Enter the medical's name.").max(80, "Name is too long."),
  address: z.string().trim().min(3, "Enter the address.").max(200, "Address is too long."),
  phone: z.string().trim().min(1, "Enter the phone number."),
  routeId: z.string().min(1, "Pick a route."),
});

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const last10 = (digits: string) => digits.slice(-10);

/**
 * A salesman adds a medical that is not in the app yet (a new retailer), then
 * goes straight to its visit form. The shop gets no account code: that is
 * issued later when billing creates the party.
 */
export async function addRetailer(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await assertRole(["SALESMAN"]);
  const db = getOrgScopedDb(session.orgId);

  const parsed = addRetailerSchema.safeParse({
    name: formData.get("name"),
    address: formData.get("address"),
    phone: formData.get("phone"),
    routeId: formData.get("routeId"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the details." };
  }
  const { address, routeId } = parsed.data;
  const name = squash(parsed.data.name);

  const wa = toWhatsAppNumber(parsed.data.phone);
  if (!wa || last10(wa).length < 10) {
    return { ok: false, error: "Enter a valid 10-digit mobile number." };
  }
  const phone = last10(wa);

  // The route must be one of the salesman's own.
  const mine = await db.routeAssignment.findFirst({ where: { userId: session.userId as string, routeId } });
  if (!mine) return { ok: false, error: "You can add a retailer only on your own routes." };

  // Do not create a second copy of a shop that is already in the app.
  const samePhone = await db.store.findFirst({
    where: { phone: { contains: phone } },
    select: { name: true, route: { select: { name: true } } },
  });
  if (samePhone) {
    return {
      ok: false,
      error: `This number is already in the app for ${samePhone.name}${samePhone.route ? ` (${samePhone.route.name})` : ""}. Search that medical instead.`,
    };
  }
  const sameName = await db.store.findFirst({
    where: { routeId, name: { equals: name, mode: "insensitive" } },
    select: { name: true },
  });
  if (sameName) {
    return { ok: false, error: `${sameName.name} is already on this route. Search it instead of adding it again.` };
  }

  const count = await db.store.count({ where: { routeId } });
  const store = await db.store.create({
    data: { orgId: session.orgId, name, address: squash(address), phone, routeId, visitSequence: count + 1 },
  });
  // The salesman's "today's visit order" list reads the route's visit list, so the new shop must be on it.
  await db.routeStore.create({
    data: { orgId: session.orgId, routeId, storeId: store.id, visitSequence: count + 1 },
  });

  revalidatePath("/team/salesman/stores");
  revalidatePath(`/team/salesman/routes/${routeId}`);
  revalidatePath("/team/outstanding");
  redirect(`/team/salesman/stores/${store.id}/visit`);
}
