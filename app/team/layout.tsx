import type { Metadata } from "next";

/**
 * KMPN's team: every client's portal, read-only, as the client sees it. Who
 * may open it is checked on each page (lib/admin/auth.ts, requireTeam), so the
 * login page can send people back to the exact page they asked for.
 */
export const metadata: Metadata = {
  title: "بوابات العملاء · فريق كامبين",
  robots: { index: false, follow: false },
};

export default function TeamLayout({ children }: { children: React.ReactNode }) {
  return children;
}
