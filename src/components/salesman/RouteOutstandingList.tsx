"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronDown, MessageCircle, ShoppingBag, Check, MapPinCheck, MapPinOff, CalendarClock, Zap, ClipboardCheck } from "lucide-react";
import { getMyRouteParties, type HomeParty } from "@/actions/salesmanHomeActions";
import { startOrderingForParty } from "@/actions/staffOrderActions";
import { markPartyVisit, addPartyReminder, completeReminder, type ReminderInfo } from "@/actions/fieldActions";
import { visitTomorrowMessage, orderTodayMessage } from "@/lib/routeMessages";
import { buildWhatsAppLink } from "@/lib/waLink";
import { clsx } from "@/lib/clsx";

export interface HomeRoute {
  id: string;
  name: string;
  total: number;
  partiesWithDues: number;
  parties: number;
}

const TIER_LABEL = ["Owe money", "Bought this year", "Other parties"] as const;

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
      // A copy saved by an older version may lack the newer fields.
      setParties(
        Object.fromEntries(
          Object.entries(saved.parties).map(([id, list]) => [
            id,
            list.map((x) => ({ ...x, tier: x.tier ?? 2, todayMark: x.todayMark ?? null, reminders: x.reminders ?? [] })),
          ]),
        ),
      );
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

  function patchParty(routeId: string, storeId: string, patch: Partial<HomeParty>) {
    setParties((prev) => ({ ...prev, [routeId]: (prev[routeId] ?? []).map((p) => (p.storeId === storeId ? { ...p, ...patch } : p)) }));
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
                  {parties[r.id]?.map((p, i, all) => (
                    <PartyRow
                      key={p.storeId}
                      party={p}
                      seed={i}
                      heading={i === 0 || all[i - 1].tier !== p.tier ? TIER_LABEL[p.tier] : null}
                      sent={sent[p.storeId] ?? []}
                      onSent={(kind) => markSent(p.storeId, kind)}
                      onOrder={() => remember(p.storeId)}
                      onPatch={(patch) => patchParty(r.id, p.storeId, patch)}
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

type Position = { latitude: number; longitude: number; accuracy: number };

function getPosition(timeoutMs: number): Promise<Position | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 },
    );
  });
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const dayLabel = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const todayKey = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const tomorrowKey = () => new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const KIND_LABEL = { PAYMENT: "Payment", ORDER: "Order", ISSUE: "Pending issue" } as const;

function PartyRow({
  party: p,
  seed,
  heading,
  sent,
  onSent,
  onOrder,
  onPatch,
}: {
  party: HomeParty;
  seed: number;
  heading: string | null;
  sent: string[];
  onSent: (kind: "visit" | "order") => void;
  onOrder: () => void;
  onPatch: (patch: Partial<HomeParty>) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"MET" | "NOT_MET" | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const oldest = p.bills.find((b) => b.amount > 0);

  function openShop(path: string) {
    onOrder();
    setError(null);
    start(async () => {
      const res = await startOrderingForParty(p.storeId);
      if (!res.ok) setError(res.error ?? "Could not open the shop for this party.");
      else router.push(path);
    });
  }

  // The first tap asks "tap again"; the second records. Stops an accidental tap
  // from counting as a visit.
  function tapVisit(outcome: "MET" | "NOT_MET") {
    setError(null);
    if (confirm !== outcome) {
      setConfirm(outcome);
      setTimeout(() => setConfirm((c) => (c === outcome ? null : c)), 4000);
      return;
    }
    setConfirm(null);
    setBusy(outcome);
    onOrder();
    (async () => {
      try {
        const pos = await getPosition(outcome === "NOT_MET" ? 20_000 : 8_000);
        if (outcome === "NOT_MET" && !pos) {
          setError("Could not get your location. Switch on location (GPS) and allow it for this app, then try again.");
          return;
        }
        const res = await markPartyVisit({ storeId: p.storeId, outcome, ...(pos ?? {}) });
        if (!res.ok) setError(res.error ?? "Could not save the visit.");
        else onPatch({ todayMark: { outcome, at: res.at ?? new Date().toISOString() } });
      } finally {
        setBusy(null);
      }
    })();
  }

  const btn = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold disabled:opacity-60";
  const off = "bg-slate-100 text-slate-400";
  const mark = p.todayMark;

  return (
    <li data-scroll-id={p.storeId} className="px-4 py-3">
      {heading && <p className="-mx-4 -mt-3 mb-2 bg-slate-50 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">{heading}</p>}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/team/outstanding/party/${p.storeId}`} onClick={onOrder} className="font-semibold text-blue-800 underline decoration-blue-200 underline-offset-2">
            {p.name}
          </Link>
          <p className="text-xs text-slate-500">
            {p.code ? `${p.code} · ` : ""}
            {p.bills.length} bills{oldest?.days != null ? ` · oldest ${oldest.days} days` : ""}
          </p>
          {mark && (
            <p className={clsx("mt-0.5 text-xs font-semibold", mark.outcome === "MET" ? "text-green-700" : "text-orange-700")}>
              {mark.outcome === "MET" ? "✓ Visited" : "✗ Visited, person not met"} · {clock(mark.at)}
            </p>
          )}
        </div>
        <span className={clsx("shrink-0 font-bold tabular-nums", p.total > 0 ? "text-red-700" : "text-green-700")}>
          {p.total > 0 ? inr(p.total) : "No dues"}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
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
          <span className={clsx(btn, off)}>No WhatsApp no.</span>
        )}
        {p.whatsapp ? (
          <a
            href={buildWhatsAppLink(p.whatsapp, orderTodayMessage(p, seed))}
            target="_blank"
            rel="noopener"
            onClick={() => onSent("order")}
            className={clsx(btn, "bg-amber-500 text-white hover:bg-amber-600")}
          >
            {sent.includes("order") ? <Check size={15} /> : <MessageCircle size={15} />} आज ऑर्डर आहे का?
          </a>
        ) : (
          <span className={clsx(btn, off)}>No WhatsApp no.</span>
        )}

        <button
          type="button"
          onClick={() => tapVisit("MET")}
          disabled={busy != null}
          className={clsx(btn, confirm === "MET" ? "bg-green-700 text-white" : "border border-green-600 bg-white text-green-700")}
        >
          <MapPinCheck size={15} /> {busy === "MET" ? "Saving…" : confirm === "MET" ? "Tap again to confirm" : "Mark visit"}
        </button>
        <button
          type="button"
          onClick={() => tapVisit("NOT_MET")}
          disabled={busy != null}
          className={clsx(btn, confirm === "NOT_MET" ? "bg-orange-600 text-white" : "border border-orange-500 bg-white text-orange-700")}
        >
          <MapPinOff size={15} /> {busy === "NOT_MET" ? "Getting location…" : confirm === "NOT_MET" ? "Tap again to confirm" : "Visit, person not met"}
        </button>

        <button
          type="button"
          onClick={() => setFormOpen((o) => !o)}
          className={clsx(btn, "border border-violet-500 bg-white text-violet-700")}
        >
          <CalendarClock size={15} /> Follow-up on a date
        </button>
        <button
          type="button"
          onClick={() => openShop("/shop/fast-order")}
          disabled={pending}
          className={clsx(btn, "border border-blue-600 bg-white text-blue-700")}
        >
          <Zap size={15} /> Frequent items
        </button>

        <button
          type="button"
          onClick={() => openShop("/shop/home")}
          disabled={pending}
          className={clsx(btn, "col-span-2 bg-blue-700 text-white hover:bg-blue-800")}
        >
          <ShoppingBag size={15} /> {pending ? "Opening…" : "Take order"}
        </button>
      </div>

      {formOpen && (
        <ReminderForm
          storeId={p.storeId}
          onCancel={() => setFormOpen(false)}
          onSaved={(r) => {
            onPatch({ reminders: [...p.reminders, r] });
            setFormOpen(false);
          }}
        />
      )}

      {p.reminders.length > 0 && (
        <ul className="mt-2 space-y-1">
          {p.reminders.map((r) => (
            <ReminderChip key={r.id} r={r} onDone={() => onPatch({ reminders: p.reminders.filter((x) => x.id !== r.id) })} />
          ))}
        </ul>
      )}
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </li>
  );
}

function ReminderChip({ r, onDone }: { r: ReminderInfo; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const late = r.dueDate < todayKey();
  return (
    <li className={clsx("flex items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs", late ? "bg-red-50 text-red-800" : "bg-violet-50 text-violet-900")}>
      <span className="min-w-0">
        <span className="font-semibold">
          {KIND_LABEL[r.kind]} · {r.handler === "OFFICE" ? "Office" : "Me"} · {late ? "was due " : ""}
          {dayLabel(r.dueDate)}
        </span>
        <span className="block break-words">{r.note}</span>
      </span>
      {r.handler === "SELF" && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const res = await completeReminder(r.id);
            if (res.ok) onDone();
            else setBusy(false);
          }}
          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2 py-1 font-semibold text-violet-700 shadow-sm"
        >
          <ClipboardCheck size={13} /> Done
        </button>
      )}
    </li>
  );
}

function ReminderForm({ storeId, onCancel, onSaved }: { storeId: string; onCancel: () => void; onSaved: (r: ReminderInfo) => void }) {
  const [kind, setKind] = useState<ReminderInfo["kind"]>("PAYMENT");
  const [handler, setHandler] = useState<ReminderInfo["handler"]>("SELF");
  const [date, setDate] = useState(tomorrowKey());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const chip = (on: boolean) => clsx("min-h-9 flex-1 rounded-lg border px-2 text-xs font-semibold", on ? "border-violet-600 bg-violet-600 text-white" : "border-slate-300 bg-white text-slate-700");

  async function save() {
    setBusy(true);
    setErr(null);
    const res = await addPartyReminder({ storeId, kind, handler, dueDate: date, note });
    setBusy(false);
    if (!res.ok || !res.reminder) return setErr(res.error ?? "Could not save.");
    onSaved(res.reminder);
  }

  return (
    <div className="mt-2 space-y-2 rounded-xl border border-violet-200 bg-violet-50/50 p-3">
      <div className="flex gap-1.5">
        {(["PAYMENT", "ORDER", "ISSUE"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={chip(kind === k)}>
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setHandler("SELF")} className={chip(handler === "SELF")}>
          I will follow up
        </button>
        <button type="button" onClick={() => setHandler("OFFICE")} className={chip(handler === "OFFICE")}>
          Office to follow up
        </button>
      </div>
      <input
        type="date"
        value={date}
        min={todayKey()}
        onChange={(e) => setDate(e.target.value)}
        className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
      />
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder="Note, e.g. will pay ₹5,000 · wants 10 strips of … · wrong rate on bill 1234"
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
      />
      {err && <p className="text-xs text-red-700">{err}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={busy || !note.trim()} className="min-h-10 flex-1 rounded-lg bg-violet-600 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "Saving…" : "Save follow-up"}
        </button>
        <button type="button" onClick={onCancel} className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700">
          Cancel
        </button>
      </div>
    </div>
  );
}
