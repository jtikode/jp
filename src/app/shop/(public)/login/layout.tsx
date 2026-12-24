import type { Metadata } from "next";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/lib/siteMeta";

// The sign-in page is where visitors, and Google, land from app.jpkop.in. The
// page itself runs in the browser, so its title and description live here.
export const metadata: Metadata = {
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
};

export default function ShopLoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
