"use client";

import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import type { CreditPin, PinPrecision } from "@/lib/creditMap";
import { DUE_COLOURS, DUE_HEX, type DueColour } from "@/lib/dueAge";
import { DueColourPill } from "@/components/followup/DueBadge";

type Mode = "age" | "route";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const PRECISION_TEXT: Record<PinPrecision, string> = {
  exact: "Exact spot (GPS from a visit)",
  area: "Placed by area and town, so it can be a few streets off",
  town: "Placed by town or village only, so the pin is the middle of the town",
  rough: "Rough spot only. Check the address before relying on it",
};

// Parties that share one point are spread in a small ring so each can be tapped.
function spread(pins: CreditPin[]): Map<string, [number, number]> {
  const groups = new Map<string, CreditPin[]>();
  for (const p of pins) {
    const key = `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
    const list = groups.get(key);
    if (list) list.push(p);
    else groups.set(key, [p]);
  }
  const out = new Map<string, [number, number]>();
  for (const list of groups.values()) {
    list.forEach((p, i) => {
      if (list.length === 1) return out.set(p.storeId, [p.lat, p.lng]);
      const angle = i * 2.399963;
      const metres = 45 * Math.sqrt(i + 0.5);
      out.set(p.storeId, [
        p.lat + (metres * Math.sin(angle)) / 111320,
        p.lng + (metres * Math.cos(angle)) / (111320 * Math.cos((p.lat * Math.PI) / 180)),
      ]);
    });
  }
  return out;
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

// Zooms to the main cluster. A few far-off pins (a wrongly matched town, say)
// are left out of the view so they cannot stretch it across the whole country;
// they are still on the map and reachable by zooming out.
function FitTo({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    let view = points;
    if (points.length > 3) {
      const midLat = median(points.map((p) => p[0]));
      const midLng = median(points.map((p) => p[1]));
      const near = points.filter((p) => Math.abs(p[0] - midLat) <= 1.5 && Math.abs(p[1] - midLng) <= 1.5);
      if (near.length > 0) view = near;
    }
    map.fitBounds(L.latLngBounds(view), { padding: [30, 30], maxZoom: 14 });
  }, [map, points]);
  return null;
}

export function CreditMap({
  pins,
  colourLabels,
}: {
  pins: CreditPin[];
  colourLabels: Record<DueColour, string>;
}) {
  const [mode, setMode] = useState<Mode>("age");
  const [route, setRoute] = useState("");
  const [query, setQuery] = useState("");

  const routes = useMemo(() => [...new Set(pins.map((p) => p.route))].sort((a, b) => a.localeCompare(b)), [pins]);
  const routeColour = useMemo(
    () => new Map(routes.map((r, i) => [r, `hsl(${Math.round((i * 137.508) % 360)} 62% 42%)`])),
    [routes],
  );
  const positions = useMemo(() => spread(pins), [pins]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pins.filter(
      (p) =>
        (!route || p.route === route) &&
        (!q || p.name.toLowerCase().includes(q) || (p.code ?? "").toLowerCase() === q || p.address.toLowerCase().includes(q)),
    );
  }, [pins, route, query]);
  const focus = useMemo(() => shown.map((p) => positions.get(p.storeId) as [number, number]), [shown, positions]);

  // Rough pins are drawn first so a precise pin is never hidden under one.
  const drawOrder = useMemo(
    () => [...shown].sort((a, b) => Number(b.precision === "rough") - Number(a.precision === "rough")),
    [shown],
  );

  const byColour = useMemo(() => {
    const out: Record<DueColour, { count: number; total: number }> = {
      red: { count: 0, total: 0 },
      orange: { count: 0, total: 0 },
      green: { count: 0, total: 0 },
      none: { count: 0, total: 0 },
    };
    for (const p of shown) {
      out[p.colour].count += 1;
      out[p.colour].total += p.outstanding;
    }
    return out;
  }, [shown]);
  const shownTotal = shown.reduce((a, p) => a + p.outstanding, 0);

  const paint = (p: CreditPin) => (mode === "age" ? DUE_HEX[p.colour] : (routeColour.get(p.route) as string));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <p className="mb-1 text-sm font-medium text-slate-600">Colour pins by</p>
          <div className="inline-flex overflow-hidden rounded-lg border border-slate-300">
            {(
              [
                ["age", "Payment age"],
                ["route", "Route"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                aria-pressed={mode === key}
                className={`min-h-11 px-4 text-sm font-semibold ${
                  mode === key ? "bg-blue-700 text-white" : "bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {routes.length > 1 && (
          <div>
            <label htmlFor="credit-map-route" className="mb-1 block text-sm font-medium text-slate-600">
              Route
            </label>
            <select
              id="credit-map-route"
              value={route}
              onChange={(e) => setRoute(e.target.value)}
              className="min-h-11 w-48 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All routes</option>
              {routes.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="min-w-[10rem] flex-1">
          <label htmlFor="credit-map-search" className="mb-1 block text-sm font-medium text-slate-600">
            Find a medical
          </label>
          <input
            id="credit-map-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, code or area"
            autoComplete="off"
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
          />
        </div>
      </div>

      <p className="text-sm text-slate-600">
        <span className="font-bold text-slate-900">{shown.length}</span> {shown.length === 1 ? "party" : "parties"} on the map ·{" "}
        <span className="font-bold text-red-700">{inr(shownTotal)}</span> outstanding
      </p>

      <div className="relative overflow-hidden rounded-xl border border-slate-200">
        <MapContainer center={[16.7, 74.24]} zoom={9} scrollWheelZoom style={{ height: "62vh", minHeight: 380, width: "100%" }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitTo points={focus} />
          {drawOrder.map((p) => {
            const colour = paint(p);
            const rough = p.precision === "rough";
            return (
              <CircleMarker
                key={p.storeId}
                center={positions.get(p.storeId) as [number, number]}
                radius={8}
                pathOptions={{
                  color: rough ? colour : "#ffffff",
                  weight: rough ? 2 : 1.5,
                  fillColor: colour,
                  fillOpacity: rough ? 0.25 : 0.92,
                }}
              >
                <Popup>
                  <div className="space-y-1 text-sm">
                    <p className="font-bold text-slate-900">{p.name}</p>
                    <p className="text-slate-500">
                      {p.route}
                      {p.code ? ` · code ${p.code}` : ""}
                    </p>
                    {p.address && <p className="text-slate-500">{p.address}</p>}
                    <p className="text-base font-bold text-red-700">{inr(p.outstanding)}</p>
                    <DueColourPill colour={p.colour} label={colourLabels[p.colour]} />
                    <p className="text-xs text-slate-500">{PRECISION_TEXT[p.precision]}</p>
                    <Link href={`/team/outstanding/party/${p.storeId}`} className="inline-block font-semibold text-blue-700 hover:underline">
                      Open bills →
                    </Link>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
        {shown.length === 0 && (
          <p className="pointer-events-none absolute inset-x-0 top-1/2 z-[1000] -translate-y-1/2 text-center text-sm font-semibold text-slate-600">
            No party matches. Clear the search or pick another route.
          </p>
        )}
      </div>

      {mode === "age" ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {DUE_COLOURS.map((c) => (
            <li key={c} className="rounded-lg border border-slate-200 bg-white p-2">
              <DueColourPill colour={c} label={colourLabels[c]} />
              <p className="mt-1 text-sm text-slate-600">
                <span className="font-bold text-slate-900">{byColour[c].count}</span> · {inr(byColour[c].total)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="flex max-h-32 flex-wrap gap-2 overflow-y-auto">
          {routes.map((r) => (
            <li key={r}>
              <button
                type="button"
                onClick={() => setRoute(route === r ? "" : r)}
                aria-pressed={route === r}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  route === r ? "border-blue-700 bg-blue-50 text-blue-900" : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: routeColour.get(r) }} />
                {r}
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-slate-500">
        Filled pins are placed by town or area from the address, so treat them as tentative. Faded pins are only a rough spot. A
        pin turns exact once a salesman saves the shop&rsquo;s GPS on a visit. Colours follow the latest outstanding upload.
      </p>
    </div>
  );
}
