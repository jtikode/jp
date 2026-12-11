"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, CalendarClock, Gift, LayoutGrid } from "lucide-react";
import { clsx } from "@/lib/clsx";
import { t, type Lang } from "@/lib/i18n";
import { MORE_LINKS } from "@/components/salesman/moreLinks";

// Four buttons, always on screen at the bottom like a phone app:
// Home (outstanding by route), Near Expiry, Offers, More (everything else).
export function SalesmanNav({ lang }: { lang: Lang }) {
  const pathname = usePathname();
  const onMorePage = pathname.startsWith("/team/salesman/more") || MORE_LINKS.some((l) => pathname.startsWith(l.href));

  const links = [
    { href: "/team/salesman/dashboard", label: t(lang, "nav_home"), icon: Home, active: pathname.startsWith("/team/salesman/dashboard") },
    { href: "/team/salesman/near-expiry", label: t(lang, "nav_near_expiry"), icon: CalendarClock, active: pathname.startsWith("/team/salesman/near-expiry") },
    { href: "/team/salesman/offers", label: t(lang, "nav_offers"), icon: Gift, active: pathname.startsWith("/team/salesman/offers") },
    { href: "/team/salesman/more", label: t(lang, "nav_more"), icon: LayoutGrid, active: onMorePage },
  ];

  return (
    <nav
      aria-label="Menu"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_8px_rgba(15,23,42,0.06)] backdrop-blur"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {links.map(({ href, label, icon: Icon, active }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold",
                active ? "text-blue-700" : "text-slate-500 hover:text-slate-800",
              )}
            >
              <Icon size={24} strokeWidth={active ? 2.4 : 1.8} />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
