import Link from "next/link";
import { buildTelLink, buildWhatsAppLink } from "@/lib/waLink";
import { storeLabel } from "@/lib/storeLabel";
import { Stars } from "@/components/telecaller/Stars";
import { DueColourPill } from "@/components/followup/DueBadge";
import { DUE_HEX, dueColour, dueColourLabels } from "@/lib/dueAge";
import type { PaymentStatus } from "@/lib/telecallerDues";
import type { CallStore } from "@/lib/telecallerStores";
import type { OrderStats } from "@/lib/partyStars";

const perMonthLabel = (n: number) =>
  n === 0 ? "No order in 3 months" : `${n < 1 ? "Under 1" : Math.round(n * 10) / 10} a month`;

/** One shop on the order call list: what matters for the call, then big buttons. */
export function CallRow({
  store,
  stats,
  due,
  href,
  lastCalled,
}: {
  store: CallStore;
  stats?: OrderStats;
  due?: PaymentStatus;
  href: string;
  lastCalled?: string | null;
}) {
  const colour = due ? dueColour(due.oldestBill) : null;
  return (
    <li
      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
      style={colour ? { borderLeftColor: DUE_HEX[colour], borderLeftWidth: 6 } : undefined}
    >
      <Link href={href} className="block">
        <span className="flex items-start justify-between gap-2">
          <span className="font-semibold text-slate-900">{storeLabel(store.name, store.externalCode)}</span>
          <Stars count={stats?.stars ?? 0} />
        </span>
        <span className="block text-sm text-slate-500">{store.address}</span>
        <span className="mt-1 block text-xs text-slate-600">
          {stats ? perMonthLabel(stats.perMonth) : "Never bought"}
          {stats?.lastOrder && ` · last order ${stats.lastOrder}`}
          {lastCalled && ` · called ${lastCalled}`}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-2">
          {due && colour ? (
            <>
              <DueColourPill colour={colour} label={dueColourLabels()[colour]} />
              <span className="text-xs font-semibold text-slate-700">₹{Math.round(due.amount).toLocaleString("en-IN")} due</span>
            </>
          ) : (
            <span className="text-xs text-slate-500">No dues</span>
          )}
        </span>
      </Link>
      {store.phone ? (
        <div className="mt-2 flex gap-2">
          <a
            href={buildTelLink(store.phone)}
            className="flex min-h-11 flex-[2] items-center justify-center rounded-lg bg-blue-700 text-sm font-semibold text-white"
          >
            Call {store.phone}
          </a>
          <a
            href={buildWhatsAppLink(store.phone)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-green-600 text-sm font-semibold text-white"
          >
            WhatsApp
          </a>
        </div>
      ) : (
        <Link href={href} className="mt-2 block text-xs font-semibold text-amber-700">
          No phone number. Tap to add one.
        </Link>
      )}
    </li>
  );
}
