import Image from "next/image";
import { MessageCircle } from "lucide-react";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import { Card } from "@/components/ui/Card";
import { OfferExpiryBadge } from "@/components/shop/OfferExpiryBadge";
import { getOfferBundle } from "@/lib/bannerBundle";
import { buildOfferShareText } from "@/lib/offerShare";
import { getLang } from "@/lib/langCookie";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

// The live offers, to show a shop owner on the salesman's phone, or to send
// to any party on WhatsApp in one tap.
export default async function SalesmanOffersPage() {
  const session = await requireRole(["SALESMAN"]);
  const orgId = session.orgId as string;
  const db = getOrgScopedDb(orgId);
  const lang = await getLang();

  const offers = await db.shopBanner.findMany({
    where: { placement: "OFFER", active: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    orderBy: { sortOrder: "asc" },
  });
  const bundles = await Promise.all(offers.map((o) => getOfferBundle(orgId, o).catch(() => null)));

  return (
    <div className="mx-auto max-w-md space-y-3">
      <Card>
        <h1 className="text-lg font-bold text-slate-900">{t(lang, "shop_special_offers")}</h1>
        <p className="mt-1 text-sm text-slate-500">Show these to the shop, or send one on WhatsApp.</p>
      </Card>

      {offers.map((o, i) => {
        const bundle = bundles[i];
        const text = buildOfferShareText({
          title: o.title,
          lines: (bundle?.lines ?? []).map((l) => ({ name: l.name, quantity: l.quantity, freeQty: l.freeQty, unitPrice: l.unitPrice })),
          endsAt: o.expiresAt,
        });
        return (
          <div key={o.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="relative">
              <Image
                src={o.imageUrl}
                alt={o.title ?? "Offer"}
                width={1080}
                height={1350}
                sizes="100vw"
                className="aspect-[4/5] w-full object-contain"
                unoptimized
              />
              <OfferExpiryBadge expiresAt={o.expiresAt} lang={lang} />
            </div>
            <div className="flex items-center justify-between gap-3 p-3">
              <p className="min-w-0 font-semibold text-slate-900">{o.title ?? ""}</p>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(text)}`}
                target="_blank"
                rel="noopener"
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-green-600 px-3 text-xs font-semibold text-white hover:bg-green-700"
              >
                <MessageCircle size={15} /> Send
              </a>
            </div>
          </div>
        );
      })}
      {offers.length === 0 && (
        <Card>
          <p className="py-6 text-center text-slate-400">{t(lang, "shop_no_offers")}</p>
        </Card>
      )}
    </div>
  );
}
