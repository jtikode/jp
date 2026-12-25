import { requireRole } from "@/lib/permissions";
import { loadCalendarRoutes } from "@/lib/giftCalendars";
import { GiftCalendarsView } from "@/components/GiftCalendarsView";

export default async function SalesmanGiftCalendarsPage({ searchParams }: { searchParams: Promise<{ route?: string }> }) {
  const session = await requireRole(["SALESMAN"]);
  const { route } = await searchParams;
  const routes = await loadCalendarRoutes(session.orgId, session.userId as string);
  return <GiftCalendarsView routes={routes} routeId={route} base="/team/salesman/gift-calendars" />;
}
