import { requireRole } from "@/lib/permissions";
import { loadCalendarRoutes } from "@/lib/giftCalendars";
import { GiftCalendarsView } from "@/components/GiftCalendarsView";

export default async function AdminGiftCalendarsPage({ searchParams }: { searchParams: Promise<{ route?: string }> }) {
  const session = await requireRole(["ADMIN"]);
  const { route } = await searchParams;
  const routes = await loadCalendarRoutes(session.orgId);
  return <GiftCalendarsView routes={routes} routeId={route} base="/team/admin/gift-calendars" />;
}
