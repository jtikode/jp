import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSeriesOutstanding, getSeriesViewer, markSeriesOpened } from "@/lib/seriesOutstanding";
import { SeriesOutstandingView, SeriesSignOut } from "@/components/series/SeriesOutstandingView";

export const metadata: Metadata = { title: "Outstanding | J P Traders", robots: { index: false, follow: false } };

export const dynamic = "force-dynamic";

export default async function SeriesOutstandingPage() {
  const me = await getSeriesViewer();
  if (!me) redirect("/series/login");
  await markSeriesOpened(me.orgId, me.loginId);

  const { parties, updatedAt } = await getSeriesOutstanding(me.orgId, me.series);

  return (
    <div className="min-h-dvh bg-slate-100 pb-10">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-slate-900">Outstanding: {me.series.join(", ")}</h1>
            <p className="truncate text-xs text-slate-500">
              {me.name}
              {updatedAt
                ? ` · updated ${updatedAt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}`
                : ""}
            </p>
          </div>
          <SeriesSignOut />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pt-4">
        <SeriesOutstandingView parties={parties} series={me.series} now={new Date().getTime()} />
      </main>
    </div>
  );
}
