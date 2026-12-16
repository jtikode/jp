"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "@/lib/clsx";

const LINKS = [
  { href: "/team/telecaller/dashboard", label: "Dashboard" },
  { href: "/team/telecaller/orders", label: "Order Calls" },
  { href: "/team/telecaller/payments", label: "Payment Calls" },
  { href: "/team/outstanding", label: "Outstanding" },
  { href: "/team/followups", label: "Follow-up" },
  { href: "/team/visits", label: "Visit Tags" },
  { href: "/team/telecaller/shop-orders", label: "Orders" },
  { href: "/team/telecaller/uploads", label: "Uploads" },
  { href: "/team/telecaller/routes", label: "Routes" },
  { href: "/team/telecaller/calendar", label: "Calendar" },
  { href: "/team/board", label: "Task Board" },
];

export function TelecallerNav() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 sm:px-6">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={clsx(
            "whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold",
            pathname.startsWith(link.href)
              ? "border-blue-700 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800",
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
