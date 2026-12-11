"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Download, X } from "lucide-react";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const HIDE_KEY = "jp-sales-install-hidden";

// Shown to salesmen using the app in a browser: one tap installs "JP Sales
// Team" on the phone (full screen, own icon, no address bar). Where the
// browser can't install by itself (iPhone, some Android browsers) it shows the
// two steps to do it from the menu. Hidden inside the installed app.
export function InstallAppButton() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [show, setShow] = useState(false);
  const [help, setHelp] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const installed =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true ||
      document.referrer.startsWith("android-app://");
    let hidden = false;
    try {
      hidden = sessionStorage.getItem(HIDE_KEY) === "1";
    } catch {}
    if (installed || hidden) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only checks, read once
    setIos(/iPhone|iPad|iPod/i.test(navigator.userAgent));
    setShow(true);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    const onInstalled = () => setShow(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!show) return null;

  async function install() {
    if (!prompt) return setHelp(true);
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    setPrompt(null);
    if (outcome === "accepted") setShow(false);
  }

  function hide() {
    try {
      sessionStorage.setItem(HIDE_KEY, "1");
    } catch {}
    setShow(false);
  }

  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
      <div className="flex items-center gap-3">
        <Image src="/icons/sales-192.png" alt="" width={40} height={40} className="rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">Install the JP Sales Team app</p>
          <p className="text-xs text-slate-600">Opens full screen from your home screen, like any app.</p>
        </div>
        <button
          type="button"
          onClick={install}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800"
        >
          <Download size={16} /> Install
        </button>
        <button type="button" onClick={hide} aria-label="Hide" className="shrink-0 p-1 text-slate-400 hover:text-slate-700">
          <X size={18} />
        </button>
      </div>
      {help && (
        <p className="mt-2 text-sm text-slate-700">
          {ios
            ? "In Safari, tap the Share button, then “Add to Home Screen”."
            : "In Chrome, tap the ⋮ menu at the top right, then “Install app” or “Add to Home screen”."}
        </p>
      )}
    </div>
  );
}
