import type { Metadata } from "next";

// Links the staff app's own manifest, so a salesman can install
// "JP Sales Team" from the browser as a full-screen app on the phone.
export const metadata: Metadata = {
  manifest: "/team-manifest.webmanifest",
  appleWebApp: { capable: true, title: "JP Sales Team", statusBarStyle: "default" },
  icons: { apple: "/icons/sales-192.png" },
};

export default function TeamLayout({ children }: { children: React.ReactNode }) {
  return children;
}
