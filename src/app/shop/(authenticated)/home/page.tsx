import Link from "next/link";
import {
  Zap,
  FileText,
  Flame,
  Percent,
  Clock,
  Package,
  Receipt,
  Gift,
  ClipboardList,
  Wallet,
  Sparkles,
  BellRing,
  Crown,
} from "lucide-react";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireStoreSession } from "@/lib/retailerPermissions";
import { getLang } from "@/lib/langCookie";
import { t } from "@/lib/i18n";
import { Card } from "@/components/ui/Card";
import { BannerCarousel } from "@/components/shop/BannerCarousel";
import { NotificationOptIn } from "@/components/shop/NotificationOptIn";
import { ShopSearchBar } from "@/components/shop/ShopSearchBar";
import { WednesdayDealsStrip } from "@/components/shop/WednesdayDealsStrip";
import { getActiveWednesdayDeals, getRemainingDealQtyMap, isWednesdayToday } from "@/lib/wednesdayDeals";
import { getStartOfIstYearUtc } from "@/lib/istTime";
import { COMPANY_SALE_GROUPS, formatSaleDate } from "@/lib/companySales";
import { getOfferBundle } from "@/lib/bannerBundle";
import { getStoreRatePercent } from "@/lib/storeRates";
import { getCategoryTileCounts } from "@/lib/productSearch";
import { CategoryGrid } from "@/components/shop/CategoryGrid";
import { MissedDeals } from "@/components/shop/MissedDeals";
import { getMissedDeals } from "@/lib/missedDeals";

const MENU_TILES = [
  { href: "/shop/fast-order", key: "shop_menu_fast_order", icon: Zap, bg: "bg-amber-50", fg: "text-amber-600" },
  { href: "/shop/products", key: "shop_menu_order", icon: FileText, bg: "bg-blue-50", fg: "text-blue-600" },
  { href: "/shop/products?filter=hot", key: "shop_menu_hot_selling", icon: Flame, bg: "bg-red-50", fg: "text-red-600" },
  { href: "/shop/lowest-rate", key: "shop_menu_lowest_rate", icon: Percent, bg: "bg-lime-50", fg: "text-lime-700" },
  { href: "/shop/clearance", key: "shop_menu_clearance", icon: Clock, bg: "bg-pink-50", fg: "text-pink-600" },
  { href: "/shop/orders", key: "shop_menu_order_history", icon: Package, bg: "bg-purple-50", fg: "text-purple-600" },
  { href: "/shop/pending-bills", key: "shop_menu_pending_bills", icon: Receipt, bg: "bg-rose-50", fg: "text-rose-600" },
  { href: "/shop/offers", key: "shop_menu_offers", icon: Gift, bg: "bg-orange-50", fg: "text-orange-600" },
  { href: "/shop/request-product", key: "shop_menu_request_product", icon: ClipboardList, bg: "bg-teal-50", fg: "text-teal-600" },
  { href: "/shop/pay-online", key: "shop_menu_pay_online", icon: Wallet, bg: "bg-green-50", fg: "text-green-600" },
  { href: "/shop/order-reminder", key: "shop_menu_order_reminder", icon: BellRing, bg: "bg-indigo-50", fg: "text-indigo-600" },
] as const;

export default async function ShopHomePage() {
  const session = await requireStoreSession();
  const db = getOrgScopedDb(session.orgId);
  const lang = await getLang();
  const gold = (await getStoreRatePercent(session.orgId, session.storeId)) != null;

  const startOfYear = getStartOfIstYearUtc();
  const wednesdayDeals = isWednesdayToday() ? await getActiveWednesdayDeals(session.orgId) : [];
  const remainingByDealId = await getRemainingDealQtyMap(session.orgId, session.storeId, wednesdayDeals);

  const [heroBanners, offerBanners, loyaltyTiers, yearSpendResult, companySales, tileCounts, missedDeals] = await Promise.all([
    db.shopBanner.findMany({
      where: { placement: "HERO", active: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      orderBy: { sortOrder: "asc" },
    }),
    db.shopBanner.findMany({
      where: { placement: "OFFER", active: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      orderBy: { sortOrder: "asc" },
      take: 4,
    }),
    db.loyaltyTier.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    db.order.aggregate({
      where: { storeId: session.storeId, status: { not: "CANCELLED" }, createdAt: { gte: startOfYear } },
      _sum: { totalAmount: true },
    }),
    db.companySale.findMany({ where: { storeId: session.storeId } }),
    getCategoryTileCounts(session.orgId).catch(() => new Map<string, { total: number; inStock: number }>()),
    // A failure here must never take down the home page; it is only a teaser strip.
    getMissedDeals(session.orgId, session.storeId).catch(() => []),
  ]);

  const bundleByBannerId = new Map(
    await Promise.all(
      [...heroBanners, ...offerBanners].map(
        async (b) => [b.id, await getOfferBundle(session.orgId, b)] as const,
      ),
    ),
  );

  const salePeriodEnd = companySales[0]?.periodEnd ?? (await db.companySale.findFirst({ select: { periodEnd: true } }))?.periodEnd;
  const saleByCompany = new Map(companySales.map((c) => [c.company, Number(c.amount)]));
  const yearSpend = Number(yearSpendResult._sum.totalAmount ?? 0);
  const sortedTiers = [...loyaltyTiers].sort(
    (a, b) => Number(a.thresholdAmount) - Number(b.thresholdAmount),
  );
  const achievedTier = [...sortedTiers].reverse().find((tr) => yearSpend >= Number(tr.thresholdAmount));
  const nextTier = sortedTiers.find((tr) => yearSpend < Number(tr.thresholdAmount));
  const progressPercent = nextTier
    ? Math.max(
        0,
        Math.min(
          100,
          ((yearSpend - Number(achievedTier?.thresholdAmount ?? 0)) /
            (Number(nextTier.thresholdAmount) - Number(achievedTier?.thresholdAmount ?? 0))) *
            100,
        ),
      )
    : 100;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {gold && (
        <section className="overflow-hidden rounded-2xl border-2 border-amber-400 bg-gradient-to-br from-amber-300 via-yellow-200 to-amber-400 p-4 shadow-md">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-900 text-yellow-200 shadow">
              <Crown size={26} strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold tracking-widest text-amber-900">{t(lang, "shop_gold_badge")}</p>
              <h2 className="text-lg font-extrabold leading-tight text-amber-950">{t(lang, "shop_gold_title")}</h2>
            </div>
          </div>
          <p className="mt-3 text-sm font-semibold text-amber-950">{t(lang, "shop_gold_sub")}</p>
          <p className="mt-2 rounded-xl bg-amber-950 px-3 py-2 text-sm font-bold leading-snug text-yellow-100">
            {t(lang, "shop_gold_only_app")}
          </p>
        </section>
      )}

      <p className="text-center text-xs font-medium text-blue-700">{t(lang, "shop_ai_tagline")}</p>

      <Card>
        <h2 className="mb-3 text-base font-bold text-slate-900">{t(lang, "shop_explore")}</h2>
        <div
          className="grid gap-y-4 text-center"
          style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}
        >
          {MENU_TILES.map((tile) => {
            const Icon = tile.icon;
            return (
              <Link key={tile.href} href={tile.href} className="group flex flex-col items-center gap-1.5">
                <span
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl transition-transform group-hover:scale-105 group-active:scale-95 ${tile.bg}`}
                >
                  <Icon className={tile.fg} size={24} strokeWidth={1.75} />
                </span>
                <span className="text-center text-xs font-semibold leading-tight text-slate-700">{t(lang, tile.key)}</span>
              </Link>
            );
          })}
        </div>
      </Card>

      <ShopSearchBar lang={lang} />

      <WednesdayDealsStrip
        lang={lang}
        deals={wednesdayDeals
          .filter((d) => (remainingByDealId.get(d.id) ?? 0) > 0)
          .map((d) => ({
            productId: d.productId,
            productName: d.productName,
            dealPrice: d.dealPrice,
            normalPrice: d.normalPrice,
            remainingQty: remainingByDealId.get(d.id)!,
          }))}
      />

      <NotificationOptIn lang={lang} />

      <BannerCarousel
        lang={lang}
        banners={heroBanners.map((b) => ({
          id: b.id,
          imageUrl: b.imageUrl,
          title: b.title,
          linkUrl: b.linkUrl,
          expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
          bundle: bundleByBannerId.get(b.id) ?? null,
        }))}
      />

      {offerBanners.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-slate-500">{t(lang, "shop_special_offers")}</h2>
          <BannerCarousel
            fit="contain"
            lang={lang}
            banners={offerBanners.map((b) => ({
              id: b.id,
              imageUrl: b.imageUrl,
              title: b.title,
              linkUrl: b.linkUrl,
              expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
              bundle: bundleByBannerId.get(b.id) ?? null,
            }))}
          />
        </div>
      )}

      <MissedDeals deals={missedDeals} lang={lang} />

      {salePeriodEnd && (
        <Card>
          <h2 className="mb-1 text-base font-bold text-slate-900">{t(lang, "shop_company_sale_heading")}</h2>
          <p className="mb-3 text-sm text-slate-500">
            {t(lang, "shop_company_sale_note")} {t(lang, "shop_company_sale_till")} {formatSaleDate(salePeriodEnd)}
          </p>
          <table className="w-full text-left text-sm">
            <tbody>
              {COMPANY_SALE_GROUPS.map((g) => (
                <tr key={g.company} className="border-b border-slate-100 last:border-b-0">
                  <td className="py-2 pr-4 font-semibold text-slate-900">{g.company}</td>
                  <td className="py-2 text-right font-bold text-green-700">
                    ₹{Math.max(0, Math.round(saleByCompany.get(g.company) ?? 0)).toLocaleString("en-IN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {loyaltyTiers.length > 0 && (
        <Card>
          <h2 className="mb-1 text-base font-bold text-slate-900">{t(lang, "shop_loyalty_heading")}</h2>
          <p className="mb-3 text-sm text-slate-500">
            {t(lang, "shop_loyalty_spend_so_far")}: ₹{yearSpend.toLocaleString("en-IN")}
          </p>

          <div className="mb-1 h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-lime-500 to-green-600 transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {nextTier ? (
            <p className="mb-3 text-sm font-medium text-slate-700">
              ₹{(Number(nextTier.thresholdAmount) - yearSpend).toLocaleString("en-IN")}{" "}
              {t(lang, "shop_loyalty_more_to_reach")}:{" "}
              <span className="font-bold text-green-700">{nextTier.rewardText}</span>
            </p>
          ) : achievedTier ? (
            <p className="mb-3 flex items-center gap-1.5 text-sm font-bold text-green-700">
              <Sparkles size={16} strokeWidth={1.75} />
              {t(lang, "shop_loyalty_unlocked")}: {achievedTier.rewardText}
            </p>
          ) : null}

          <table className="w-full text-left text-sm">
            <tbody>
              {loyaltyTiers.map((tier) => {
                const reached = yearSpend >= Number(tier.thresholdAmount);
                return (
                  <tr key={tier.id} className="border-b border-slate-100 last:border-b-0">
                    <td className={`py-2 pr-4 font-semibold ${reached ? "text-green-700" : "text-slate-900"}`}>
                      {reached ? "✓ " : ""}₹{Number(tier.thresholdAmount).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2 text-slate-600">{tier.rewardText}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <CategoryGrid lang={lang} counts={tileCounts} />
    </div>
  );
}
