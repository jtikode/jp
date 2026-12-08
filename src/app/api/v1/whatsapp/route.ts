import { z } from "zod";
import { apiHandler } from "@/lib/apiHandler";
import { assertOwnStoreSession } from "@/lib/retailerPermissions";
import { getOrgScopedDb } from "@/lib/orgScopedDb";

const schema = z.object({ orderGiverWhatsapp: z.string().trim().regex(/^\+?[0-9 ()-]{10,20}$/, "Enter a valid WhatsApp number.") });

export function POST(request: Request) {
  return apiHandler(async () => {
    const session = await assertOwnStoreSession();
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter a valid WhatsApp number." };
    await getOrgScopedDb(session.orgId).store.update({
      where: { id: session.storeId },
      data: { orderGiverWhatsapp: parsed.data.orderGiverWhatsapp },
    });
    return { ok: true };
  });
}
