import { Card } from "@/components/ui/Card";
import { CreditMapLoader } from "@/components/map/CreditMapLoader";
import { dueColourLabels } from "@/lib/dueAge";
import { storeLabel } from "@/lib/storeLabel";
import type { CreditMapData } from "@/lib/creditMap";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// The credit-party map with its "not on the map" list, shared by the admin and
// salesman pages. Each page decides whose parties it passes in.
export function CreditMapPanel({ data, heading, intro }: { data: CreditMapData; heading: string; intro: string }) {
  const placedTotal = data.pins.reduce((a, p) => a + p.outstanding, 0);
  const unplacedTotal = data.unplaced.reduce((a, p) => a + p.outstanding, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Card>
        <h1 className="text-xl font-bold text-slate-900">{heading}</h1>
        <p className="mt-1 text-sm text-slate-500">{intro}</p>
        <p className="mt-3 text-2xl font-extrabold text-red-700">{inr(data.totalOutstanding)}</p>
        <p className="text-xs text-slate-500">
          Outstanding across {data.pins.length + data.unplaced.length} parties
          {data.unplaced.length > 0 && ` · ${inr(placedTotal)} of it is on the map`}
        </p>
      </Card>

      <Card>
        {data.pins.length === 0 ? (
          <p className="py-10 text-center text-slate-400">No party with outstanding has a place on the map yet.</p>
        ) : (
          <CreditMapLoader pins={data.pins} colourLabels={dueColourLabels()} />
        )}
      </Card>

      {data.unplaced.length > 0 && (
        <Card>
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-slate-700">
              {data.unplaced.length} {data.unplaced.length === 1 ? "party" : "parties"} not on the map ({inr(unplacedTotal)})
            </summary>
            <p className="mt-2 text-xs text-slate-500">
              Their address did not match a place. They appear as soon as a salesman saves the shop&rsquo;s GPS on a visit.
            </p>
            <ul className="mt-2 divide-y divide-slate-100">
              {data.unplaced.map((p) => (
                <li key={p.storeId} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{storeLabel(p.name, p.code)}</p>
                    <p className="truncate text-xs text-slate-500">
                      {p.route}
                      {p.address ? ` · ${p.address}` : ""}
                    </p>
                  </div>
                  <p className="shrink-0 font-bold text-red-700">{inr(p.outstanding)}</p>
                </li>
              ))}
            </ul>
          </details>
        </Card>
      )}
    </div>
  );
}
