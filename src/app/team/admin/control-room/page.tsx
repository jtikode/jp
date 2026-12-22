import { redirect } from "next/navigation";

// The business dashboard now sits at the top of the admin dashboard.
export default async function ControlRoomPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const tab = (await searchParams).tab === "operations" ? "?tab=operations" : "";
  redirect(`/team/admin/dashboard${tab}`);
}
