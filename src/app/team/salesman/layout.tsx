import { requireRole } from "@/lib/permissions";
import { AppHeader } from "@/components/AppHeader";
import { SalesmanNav } from "@/components/salesman/SalesmanNav";
import { StaySignedIn } from "@/components/salesman/StaySignedIn";
import { TakeOrderButton } from "@/components/TakeOrderButton";
import { ScoreBadge } from "@/components/salesman/ScoreBadge";
import { getLang } from "@/lib/langCookie";
import { t } from "@/lib/i18n";
import { computeSalesmanScore } from "@/lib/salesmanScore";

export const dynamic = "force-dynamic";

export default async function SalesmanLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole(["SALESMAN"]);
  const lang = await getLang();
  const score = await computeSalesmanScore(session.orgId, session.userId as string);

  return (
    <div className="flex min-h-dvh flex-col bg-slate-100">
      <AppHeader
        title="Field Terminal"
        name={session.name ?? ""}
        lang={lang}
        logOutLabel={t(lang, "log_out")}
        extra={
          <>
            <TakeOrderButton />
            <ScoreBadge lang={lang} score={score} />
          </>
        }
      />
      <StaySignedIn />
      {/* Bottom padding keeps the last item clear of the fixed bottom menu. */}
      <main className="flex-1 p-4 pb-24 sm:p-6 sm:pb-24">{children}</main>
      <SalesmanNav lang={lang} />
    </div>
  );
}
