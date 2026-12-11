"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { QuantityStepper } from "@/components/shop/QuantityStepper";
import { useCart } from "@/components/shop/CartProvider";
import { t, type Lang } from "@/lib/i18n";
import type { FastOrderItem } from "@/actions/orderActions";
import { fetchProductsPage } from "@/actions/catalogSearchActions";
import type { SearchProductItem } from "@/lib/productSearch";

const LOW_STOCK_THRESHOLD = 3;
const SEARCH_DEBOUNCE_MS = 250;

interface Row {
  productId: string;
  name: string;
  company: string | null;
  unitPrice: number;
  stock: number | null;
  dealId?: string;
  maxQty?: number;
  note?: string;
}

function fromSearch(p: SearchProductItem): Row {
  return {
    productId: p.id,
    name: p.name,
    company: [p.company, p.unit].filter(Boolean).join(" · ") || null,
    unitPrice: p.deal ? p.deal.price : p.price,
    stock: p.stock,
    dealId: p.deal?.id,
    maxQty: p.deal?.remainingQty,
  };
}

export function FastOrderList({ items, lang }: { items: FastOrderItem[]; lang: Lang }) {
  const { items: cartItems, setQuantity, count } = useCart();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Row[] | null>(null);
  const [searching, setSearching] = useState(false);
  const latest = useRef(0);

  // Search the whole catalog (not just this list) so anything can be added from here.
  useEffect(() => {
    const q = query.trim();
    const id = ++latest.current;
    if (!q) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing the box clears the results
      setResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const handle = setTimeout(async () => {
      try {
        const res = await fetchProductsPage({ query: q, offset: 0, limit: 20 });
        if (id === latest.current) setResults(res.products.map(fromSearch));
      } catch {
        if (id === latest.current) setResults([]);
      } finally {
        if (id === latest.current) setSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [query]);

  const usual: Row[] = items.map((i) => ({
    productId: i.productId,
    name: i.name,
    company: i.company,
    unitPrice: i.unitPrice,
    stock: i.stock,
    note: `${t(lang, "shop_usual_qty")}: ${i.usualQuantity}`,
  }));

  const rows = results ?? usual;

  return (
    <div className="flex flex-col gap-3 pb-20">
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(lang, "shop_search_products")}
          className="pl-10"
        />
      </div>

      {results == null && usual.length === 0 && (
        <p className="py-6 text-center text-slate-400">{t(lang, "shop_no_fast_order_items")}</p>
      )}
      {results != null && results.length === 0 && !searching && (
        <p className="py-6 text-center text-slate-400">{t(lang, "shop_no_products_found")}</p>
      )}

      {rows.map((item) => {
        const quantity = cartItems.find((c) => c.productId === item.productId)?.quantity ?? 0;
        return (
          <div key={item.productId} className="rounded-xl border-2 border-slate-200 bg-white p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900">{item.name}</p>
                <p className="text-sm text-slate-500">{item.company ?? ""}</p>
              </div>
              <p className="shrink-0 text-xl font-extrabold text-blue-700">₹{item.unitPrice.toLocaleString("en-IN")}</p>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs">
                {item.stock != null &&
                  (item.stock < LOW_STOCK_THRESHOLD ? (
                    <span className="font-bold text-red-600">{t(lang, "shop_low_stock")}</span>
                  ) : (
                    <span className="font-semibold text-green-700">
                      {t(lang, "shop_in_stock")}: {item.stock}
                    </span>
                  ))}
                {item.note && <span className="ml-2 text-slate-400">{item.note}</span>}
              </p>
              <QuantityStepper
                quantity={quantity}
                onChange={(q) =>
                  setQuantity(
                    { productId: item.productId, name: item.name, unitPrice: item.unitPrice, dealId: item.dealId },
                    q,
                  )
                }
                max={item.maxQty}
                accentClassName={item.dealId ? "bg-purple-700 hover:bg-purple-800" : undefined}
              />
            </div>
          </div>
        );
      })}

      <div className="fixed inset-x-0 bottom-16 z-10 border-t-2 border-slate-200 bg-white p-3">
        <button
          type="button"
          onClick={() => router.push("/shop/checkout")}
          disabled={count === 0}
          className="mx-auto flex w-full max-w-2xl items-center justify-center rounded-xl bg-blue-700 px-6 py-3 text-base font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t(lang, "shop_go_to_checkout")}
          {count > 0 ? ` (${count})` : ""}
        </button>
      </div>
    </div>
  );
}
