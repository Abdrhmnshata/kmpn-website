import type { Metadata } from "next";

/**
 * KMPN's team. Who may open what is checked on each page (lib/admin/auth.ts:
 * requireTeam, and requireClients for the clients' portals), so the login page
 * can send people back to the exact page they asked for.
 */
export const metadata: Metadata = {
  title: "فريق كامبين",
  robots: { index: false, follow: false },
};

export default function TeamLayout({ children }: { children: React.ReactNode }) {
  return children;
}
