"use client";

import dynamic from "next/dynamic";
import type { CreditPin } from "@/lib/creditMap";
import type { DueColour } from "@/lib/dueAge";

const CreditMap = dynamic(() => import("@/components/map/CreditMap").then((m) => m.CreditMap), {
  ssr: false,
  loading: () => <p className="py-10 text-center text-slate-400">Loading map...</p>,
});

export function CreditMapLoader({ pins, colourLabels }: { pins: CreditPin[]; colourLabels: Record<DueColour, string> }) {
  return <CreditMap pins={pins} colourLabels={colourLabels} />;
}
