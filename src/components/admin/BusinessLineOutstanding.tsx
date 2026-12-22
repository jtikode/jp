import { Fragment } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { ExportExcelButton } from "@/components/ui/ExportExcelButton";
import { loadBusinessLineOutstanding, type DueFigures } from "@/lib/businessLines";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

const TONES: Record<string, string> = {
  retail: "bg-blue-50 text-blue-800",
  super: "bg-violet-50 text-violet-800",
  otc: "bg-teal-50 text-teal-800",
  hll: "bg-indigo-50 text-indigo-800",
  other: "bg-slate-100 text-slate-600",
};

function Cells({ f, strong }: { f: DueFigures; strong?: boolean }) {
  const weight = strong ? "font-semibold text-slate-900" : "text-slate-600";
  return (
    <>
      <td className={`py-2 pl-3 text-right whitespace-nowrap ${weight}`}>{inr(f.outstanding)}</td>
      <td className={`py-2 pl-3 text-right whitespace-nowrap ${weight}`}>
        {inr(f.over60)}
        <span className="block text-xs font-normal text-slate-500">{share(f.over60, f.outstanding)}%</span>
      </td>
      <td className={`py-2 pl-3 text-right whitespace-nowrap ${f.over90 > 0 ? "text-red-700" : "text-slate-500"} ${strong ? "font-semibold" : ""}`}>
        {inr(f.over90)}
        <span className="block text-xs font-normal text-slate-500">{share(f.over90, f.outstanding)}%</span>
      </td>
      <td className={`py-2 pl-3 text-right ${weight}`}>{f.parties}</td>
    </>
  );
}

export async function BusinessLineOutstanding({ orgId }: { orgId: string }) {
  const { rows, total, updatedAt } = await loadBusinessLineOutstanding(orgId);

  const exportRows = rows.flatMap((r) =>
    (r.parts.length > 0 ? r.parts : [{ ...r, label: r.label }]).map((p) => ({
      Business: r.label,
      Series: p.label,
      Outstanding: Math.round(p.outstanding),
      "Over 60 days": Math.round(p.over60),
      "Over 90 days": Math.round(p.over90),
      Parties: p.parties,
      Bills: p.bills,
    })),
  );

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Outstanding by Business</h2>
          <p className="text-xs text-slate-500">
            {updatedAt
              ? `From the upload of ${updatedAt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}. Bill age is counted up to today.`
              : "No outstanding upload yet."}
          </p>
        </div>
        <ExportExcelButton data={exportRows} filename="outstanding-by-business" />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {rows.map((r) => (
          <div key={r.key} className={`rounded-xl p-4 ${TONES[r.key]}`}>
            <p className="text-xs font-semibold">{r.label}</p>
            <p className="text-xl font-bold break-words text-slate-900 tabular-nums sm:text-2xl">{inr(r.outstanding)}</p>
            <p className="text-xs text-slate-600">
              {inr(r.over60)} over 60 days ({share(r.over60, r.outstanding)}%)
            </p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2">Business</th>
              <th className="py-2 pl-3 text-right">Outstanding</th>
              <th className="py-2 pl-3 text-right">Over 60 days</th>
              <th className="py-2 pl-3 text-right">Over 90 days</th>
              <th className="py-2 pl-3 text-right">Parties</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.key}>
                <tr className="border-b border-slate-100 align-top">
                  <th scope="row" className="py-2 font-semibold text-slate-900">
                    {r.label}
                    <span className="block text-xs font-normal text-slate-500">{r.hint}</span>
                  </th>
                  <Cells f={r} strong />
                </tr>
                {r.parts.map((p) => (
                  <tr key={p.label} className="border-b border-slate-100 align-top">
                    <th scope="row" className="py-2 pl-5 font-normal text-slate-600">
                      {p.label}
                    </th>
                    <Cells f={p} />
                  </tr>
                ))}
              </Fragment>
            ))}
            <tr className="border-t-2 border-slate-300 align-top">
              <th scope="row" className="py-2 font-bold text-slate-900">
                Total
              </th>
              <Cells f={total} strong />
            </tr>
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-sm">
        <Link href="/team/admin/dashboard#business" className="font-semibold text-blue-700 hover:underline">
          See which parties owe it, at the top of this page ↑
        </Link>
      </p>
    </Card>
  );
}
