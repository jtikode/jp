import Link from "next/link";
import { requireRole } from "@/lib/permissions";
import { getLang } from "@/lib/langCookie";
import { t } from "@/lib/i18n";
import { MORE_LINKS } from "@/components/salesman/moreLinks";
import { InstallAppButton } from "@/components/salesman/InstallAppButton";

export const dynamic = "force-dynamic";

export default async function SalesmanMorePage() {
  await requireRole(["SALESMAN"]);
  const lang = await getLang();
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <h1 className="text-xl font-bold text-slate-900">More</h1>
      <InstallAppButton />
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {MORE_LINKS.map(({ href, key, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl bg-white p-3 text-center text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <Icon size={26} className="text-blue-700" />
              {key ? t(lang, key) : label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
