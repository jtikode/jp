import Link from "next/link";
import { CalendarPartyList } from "@/components/GiftCalendars";
import { progress, type CalendarRoute } from "@/lib/giftCalendars";

/** Route picker with progress, then the chosen route's shops. */
export function GiftCalendarsView({ routes, routeId, base }: { routes: CalendarRoute[]; routeId?: string; base: string }) {
  if (routes.length === 0) {
    return <p className="rounded-xl bg-white p-4 text-sm text-slate-500">The calendar list has not been loaded yet.</p>;
  }
  const selected = routes.find((r) => r.id === routeId);
  const all = progress(routes.flatMap((r) => r.parties));

  if (selected) {
    const p = progress(selected.parties);
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <Link href={base} className="inline-block min-h-9 text-sm font-semibold text-blue-700">
          ← All routes
        </Link>
        <div className="flex items-end justify-between gap-3">
          <h1 className="text-xl font-bold text-slate-900">{selected.name}</h1>
          <p className="text-sm font-semibold tabular-nums text-slate-600">
            {p.given} of {p.total} given
          </p>
        </div>
        <CalendarPartyList key={selected.id} parties={selected.parties} />
      </div>
    );
  }

  const groups = [
    { title: "My routes", list: routes.filter((r) => r.mine) },
    { title: routes.some((r) => r.mine) ? "Routes with no salesman" : "Routes", list: routes.filter((r) => !r.mine) },
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Give calendars</h1>
        <p className="text-sm text-slate-500">
          Priority work. {all.given} of {all.total} given, {all.total - all.given} to go.
        </p>
      </div>
      {groups.map(
        (g) =>
          g.list.length > 0 && (
            <section key={g.title} className="space-y-2">
              <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{g.title}</h2>
              {g.list.map((r) => {
                const p = progress(r.parties);
                return (
                  <Link key={r.id} href={`${base}?route=${r.id}`} className="block rounded-xl bg-white p-3 shadow-sm">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold text-slate-900">{r.name}</span>
                      <span className="text-sm tabular-nums text-slate-600">
                        {p.given} of {p.total}
                      </span>
                    </span>
                    {r.salesmen.length > 0 && !r.mine && <span className="text-xs text-slate-500">{r.salesmen.join(", ")}</span>}
                    <span className="mt-2 block h-2 overflow-hidden rounded-full bg-slate-100">
                      <span className="block h-full rounded-full bg-green-600" style={{ width: `${p.total ? (p.given / p.total) * 100 : 0}%` }} />
                    </span>
                  </Link>
                );
              })}
            </section>
          ),
      )}
    </div>
  );
}
