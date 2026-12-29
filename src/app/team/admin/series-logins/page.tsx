import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { requireRole } from "@/lib/permissions";
import { billSeries } from "@/lib/billSeries";
import { Card } from "@/components/ui/Card";
import { SeriesLoginCheck } from "@/components/admin/SeriesLoginCheck";
import { ChangePasswordButton } from "@/components/admin/ChangePasswordButton";
import { ConfirmDeleteButton } from "@/components/ui/ConfirmDeleteButton";
import { NewSeriesLoginForm, SeriesEditor, type SeriesOption } from "@/components/admin/SeriesLoginControls";
import { changeSeriesLoginPassword, deleteSeriesLogin, toggleSeriesLoginActive } from "@/actions/seriesLoginActions";

export const dynamic = "force-dynamic";

export default async function SeriesLoginsPage() {
  const session = await requireRole(["ADMIN"]);
  const db = getOrgScopedDb(session.orgId);
  const [logins, entries] = await Promise.all([
    db.seriesLogin.findMany({ orderBy: { createdAt: "desc" } }),
    db.ledgerEntry.findMany({ where: { NOT: { outstandingAmount: 0 } }, select: { invoiceNo: true, outstandingAmount: true } }),
  ]);

  const bySeries = new Map<string, SeriesOption>();
  let unnumbered = 0;
  for (const e of entries) {
    const series = billSeries(e.invoiceNo);
    if (!series) {
      unnumbered += Number(e.outstandingAmount);
      continue;
    }
    const row = bySeries.get(series) ?? { series, bills: 0, amount: 0 };
    row.bills += 1;
    row.amount += Number(e.outstandingAmount);
    bySeries.set(series, row);
  }
  // A series with nothing outstanding today stays tickable while a login holds it.
  for (const s of logins.flatMap((l) => l.series)) {
    if (!bySeries.has(s)) bySeries.set(s, { series: s, bills: 0, amount: 0 });
  }
  const options = [...bySeries.values()].sort((a, b) => b.amount - a.amount);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <SeriesLoginCheck orgId={session.orgId} />

      <Card>
        <h2 className="text-lg font-bold text-slate-900">New series login</h2>
        <p className="mb-4 mt-1 text-sm text-slate-600">
          The person signs in at <span className="font-semibold">app.jpkop.in/series</span> and sees only the outstanding bills of the
          series you tick: party name, code, route and bills, with a button that opens WhatsApp to the shop&apos;s number. They cannot
          open anything else in the app.
        </p>
        <NewSeriesLoginForm options={options} />
        {Math.round(unnumbered) !== 0 && (
          <p className="mt-3 text-xs text-slate-500">
            ₹{Math.round(unnumbered).toLocaleString("en-IN")} is in lines without a series (such as &ldquo;Balance&rdquo; or blank bill
            numbers). No series login sees these.
          </p>
        )}
      </Card>

      <Card>
        <h2 className="mb-4 text-lg font-bold text-slate-900">Series logins</h2>
        <ul className="divide-y divide-slate-100">
          {logins.map((l) => (
            <li key={l.id} className="space-y-3 py-4 first:pt-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    {l.name} <span className="font-normal text-slate-500">· username {l.username}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {l.active ? "Active" : "Inactive"} ·{" "}
                    {l.lastLoginAt
                      ? `last opened ${l.lastLoginAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`
                      : "never opened"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <form action={toggleSeriesLoginActive.bind(null, l.id, !l.active)}>
                    <button type="submit" className="text-sm font-semibold text-blue-700 hover:underline">
                      {l.active ? "Deactivate" : "Activate"}
                    </button>
                  </form>
                  <ChangePasswordButton employeeName={l.name} action={changeSeriesLoginPassword.bind(null, l.id)} />
                  <ConfirmDeleteButton
                    action={deleteSeriesLogin.bind(null, l.id)}
                    confirmMessage={`Delete the login for ${l.name} (${l.username})?`}
                  />
                </div>
              </div>
              <SeriesEditor loginId={l.id} current={l.series} options={options} />
            </li>
          ))}
          {logins.length === 0 && <li className="py-4 text-center text-slate-400">No series logins yet.</li>}
        </ul>
      </Card>
    </div>
  );
}
