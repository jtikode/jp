import Link from "next/link";
import { requireRole } from "@/lib/permissions";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import { getContactLog, getTaggedParties } from "@/lib/contactHistory";
import { dueColourLabels } from "@/lib/dueAge";
import { PartyTagList } from "@/components/visits/PartyTagList";
import { ContactLog } from "@/components/visits/ContactLog";

export const dynamic = "force-dynamic";

const PERIODS = [
  [1, "24 hours"],
  [7, "7 days"],
  [30, "30 days"],
  [90, "90 days"],
] as const;

const tab = (on: boolean) =>
  `min-h-11 rounded-lg border px-4 py-2 text-sm font-semibold ${
    on ? "border-blue-700 bg-blue-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
  }`;

// A salesman sees the medicals on their own routes and their own history;
// admin and telecaller see everything.
export default async function VisitTagsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; days?: string }>;
}) {
  const session = await requireRole(["ADMIN", "SALESMAN", "TELECALLER"]);
  const { view, days: daysParam } = await searchParams;
  const showLog = view === "log";
  const days = PERIODS.find(([d]) => String(d) === daysParam)?.[0] ?? 7;
  const isSalesman = session.role === "SALESMAN";

  let body;
  if (showLog) {
    const contacts = await getContactLog(session.orgId, { days, userId: isSalesman ? session.userId : undefined });
    body = (
      <>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map(([d, label]) => (
            <Link key={d} href={`/team/visits?view=log&days=${d}`} className={tab(d === days)}>
              {label}
            </Link>
          ))}
        </div>
        <ContactLog contacts={contacts} showPeople={!isSalesman} />
      </>
    );
  } else {
    let routeIds: string[] | undefined;
    if (isSalesman) {
      const assignments = await getOrgScopedDb(session.orgId).routeAssignment.findMany({
        where: { userId: session.userId },
        select: { routeId: true },
      });
      routeIds = assignments.map((a) => a.routeId);
    }
    const parties = await getTaggedParties(session.orgId, { routeIds });
    body = <PartyTagList parties={parties} colourLabels={dueColourLabels()} />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Visit Tags</h1>
        <p className="text-sm text-slate-500">
          Filter medicals by what happened on the last visit or call. Tap a medical to read its full history.
        </p>
      </div>
      <div className="flex gap-2">
        <Link href="/team/visits" className={tab(!showLog)}>
          Medicals by tag
        </Link>
        <Link href="/team/visits?view=log" className={tab(showLog)}>
          Visit and call log
        </Link>
      </div>
      {body}
    </div>
  );
}
