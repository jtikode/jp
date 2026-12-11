"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, MessageCircle, BellRing, ShoppingBag, Check } from "lucide-react";
import { getMyRouteParties, type HomeParty } from "@/actions/salesmanHomeActions";
import { startOrderingForParty } from "@/actions/staffOrderActions";
import { visitTomorrowMessage, outstandingReminderMessage } from "@/lib/routeMessages";
import { buildWhatsAppLink } from "@/lib/waLink";
import { clsx } from "@/lib/clsx";

export interface HomeRoute {
  id: string;
  name: string;
  total: number;
  partiesWithDues: number;
  parties: number;
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// Going to WhatsApp to send can make the phone drop this page from memory.
// The open route, its loaded parties and the scroll position are kept for the
// browser tab, so on return the salesman is exactly where they left off,
// without the page loading again.
const STATE_KEY = "jp-salesman-home";
const STATE_MAX_AGE_MS = 2 * 60 * 60 * 1000;
type Saved = { at: number; open: string | null; parties: Record<string, HomeParty[]>; lastStoreId: string | null };

function readSaved(): Saved | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(STATE_KEY) ?? "null") as Saved | null;
    return s && Date.now() - s.at < STATE_MAX_AGE_MS ? s : null;
  } catch {
    return null;
  }
}

// Which messages were already sent today, per party, so a tick shows on return.
const sentKey = () => `jp-salesman-sent-${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}`;
type SentMap = Record<string, string[]>;
function readSent(): SentMap {
  try {
    return JSON.parse(localStorage.getItem(sentKey()) ?? "{}") as SentMap;
  } catch {
    return {};
  }
}

export function RouteOutstandingList({ routes }: { routes: HomeRoute[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [parties, setParties] = useState<Record<string, HomeParty[]>>({});
  const [loading, setLoading] = useState<string | null>(null);
  const [sent, setSent] = useState<SentMap>({});
  const restored = useRef(false);
  // The party the salesman last tapped a button on: on return the page scrolls
  // back to it.
  const lastStoreId = useRef<string | null>(null);

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const saved = readSaved();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore of browser storage
    setSent(readSent());
    if (saved) {
      setOpen(saved.open);
      setParties(saved.parties);
      lastStoreId.current = saved.lastStoreId;
      const target = saved.lastStoreId ?? saved.open;
      if (target) {
        // Wait for the re-opened list to be on screen, then bring that party back into view.
        let tries = 0;
        const find = () => {
          const el = document.querySelector(`[data-scroll-id="${CSS.escape(target)}"]`);
          if (el) el.scrollIntoView({ block: "center" });
          else if (tries++ < 20) setTimeout(find, 50);
        };
        setTimeout(find, 0);
      }
    }
    restored.current = true;
  }, []);

  const save = useCallback(() => {
    if (!restored.current) return;
    try {
      sessionStorage.setItem(STATE_KEY, JSON.stringify({ at: Date.now(), open, parties, lastStoreId: lastStoreId.current }));
    } catch {}
  }, [open, parties]);

  useEffect(() => {
    save();
    const onHide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", save);
    };
  }, [save]);

  function remember(storeId: string) {
    lastStoreId.current = storeId;
    save();
  }

  function markSent(storeId: string, kind: string) {
    remember(storeId);
    setSent((prev) => {
      const next = { ...prev, [storeId]: [...new Set([...(prev[storeId] ?? []), kind])] };
      try {
        localStorage.setItem(sentKey(), JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  async function toggle(id: string) {
    if (open === id) return setOpen(null);
    setOpen(id);
    if (!parties[id]) {
      setLoading(id);
      try {
        const list = await getMyRouteParties(id);
        setParties((p) => ({ ...p, [id]: list }));
      } finally {
        setLoading(null);
      }
    }
  }

  if (routes.length === 0) {
    return (
      <p className="rounded-xl bg-white p-4 text-sm text-slate-500 shadow-sm">
        No routes are given to you yet. Ask the admin to assign your routes.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {routes.map((r) => {
        const isOpen = open === r.id;
        return (
          <li key={r.id} data-scroll-id={r.id} className="overflow-hidden rounded-xl bg-white shadow-sm">
            <button
              type="button"
              onClick={() => toggle(r.id)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50"
            >
              <span>
                <span className="block font-bold text-slate-900">{r.name}</span>
                <span className="block text-xs text-slate-500">
                  {r.partiesWithDues} of {r.parties} parties owe
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span className="font-bold tabular-nums text-red-700">{inr(r.total)}</span>
                <ChevronDown size={18} className={clsx("text-slate-400 transition-transform", isOpen && "rotate-180")} />
              </span>
            </button>
            {isOpen && (
              <div className="border-t border-slate-100">
                {loading === r.id && <p className="px-4 py-3 text-sm text-slate-500">Loading parties…</p>}
                {parties[r.id]?.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">No parties on this route.</p>}
                <ul className="divide-y divide-slate-100">
                  {parties[r.id]?.map((p, i) => (
                    <PartyRow
                      key={p.storeId}
                      party={p}
                      seed={i}
                      sent={sent[p.storeId] ?? []}
                      onSent={(kind) => markSent(p.storeId, kind)}
                      onOrder={() => remember(p.storeId)}
                    />
                  ))}
                </ul>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function PartyRow({
  party: p,
  seed,
  sent,
  onSent,
  onOrder,
}: {
  party: HomeParty;
  seed: number;
  sent: string[];
  onSent: (kind: "visit" | "os") => void;
  onOrder: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const oldest = p.bills.find((b) => b.amount > 0);

  function takeOrder() {
    onOrder();
    setError(null);
    start(async () => {
      const res = await startOrderingForParty(p.storeId);
      if (!res.ok) setError(res.error ?? "Could not open the shop for this party.");
      else router.push("/shop/home");
    });
  }

  const btn = "inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold";
  const noPhone = <span className={clsx(btn, "bg-slate-100 text-slate-400")}>No WhatsApp no.</span>;

  return (
    <li data-scroll-id={p.storeId} className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">{p.name}</p>
          <p className="text-xs text-slate-500">
            {p.code ? `${p.code} · ` : ""}
            {p.bills.length} bills{oldest?.days != null ? ` · oldest ${oldest.days} days` : ""}
          </p>
        </div>
        <span className={clsx("shrink-0 font-bold tabular-nums", p.total > 0 ? "text-red-700" : "text-green-700")}>
          {p.total > 0 ? inr(p.total) : "No dues"}
        </span>
      </div>
      <div className="mt-2 flex gap-2">
        {p.whatsapp ? (
          <a
            href={buildWhatsAppLink(p.whatsapp, visitTomorrowMessage(p, seed))}
            target="_blank"
            rel="noopener"
            onClick={() => onSent("visit")}
            className={clsx(btn, "bg-green-600 text-white hover:bg-green-700")}
          >
            {sent.includes("visit") ? <Check size={15} /> : <MessageCircle size={15} />} Visit tomorrow + O/S
          </a>
        ) : (
          noPhone
        )}
        {p.whatsapp && p.total > 0 ? (
          <a
            href={buildWhatsAppLink(p.whatsapp, outstandingReminderMessage(p, seed))}
            target="_blank"
            rel="noopener"
            onClick={() => onSent("os")}
            className={clsx(btn, "bg-amber-500 text-white hover:bg-amber-600")}
          >
            {sent.includes("os") ? <Check size={15} /> : <BellRing size={15} />} O/S reminder
          </a>
        ) : (
          <span className={clsx(btn, "bg-slate-100 text-slate-400")}>
            <BellRing size={15} /> O/S reminder
          </span>
        )}
        <button
          type="button"
          onClick={takeOrder}
          disabled={pending}
          className={clsx(btn, "bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60")}
        >
          <ShoppingBag size={15} /> {pending ? "Opening…" : "Take order"}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </li>
  );
}
