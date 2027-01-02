import { Suspense } from "react";
import type { Metadata } from "next";
import { currentClient, onTeam, portalAccess } from "@/lib/portal/session";
import { isAdminEmail } from "@/lib/admin/auth";
import { doorsState } from "@/lib/portal/home";
import { myTools, toolsLink } from "@/lib/solutions/shares";
import { DoorsShell } from "@/components/portal/DoorsShell";
import { PortalLoading } from "@/components/portal/PortalLoading";
import { PortalShell } from "@/components/portal/PortalShell";
import { VisitPing } from "@/components/portal/VisitPing";

export const metadata: Metadata = {
  title: "بوابة العملاء · كامبين",
  robots: { index: false },
};

/**
 * The portal is an app of its own: a rail (phones: a bottom bar) instead of
 * the site's header and footer (components/portal/PortalShell.tsx). The
 * open sections come from the same per-request read the pages use.
 *
 * The wait for a page is a boundary here, not a loading.tsx: that one would
 * blank the page on every click, while this one only shows on the first
 * load and keeps the page on screen until the next is ready.
 */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const client = await currentClient(); // redirects to /login when signed out
  // A new account has no place here yet: the doors, without the clients' menu.
  if (await doorsState()) {
    return (
      <div className="page">
        <VisitPing />
        <DoorsShell>
          <Suspense fallback={<PortalLoading />}>{children}</Suspense>
        </DoorsShell>
      </div>
    );
  }
  const admin = client.verified && isAdminEmail(client.email);
  const [{ open, withheld }, tools, team] = await Promise.all([portalAccess(), myTools(), onTeam()]);
  return (
    <div className="page ps-page">
      <VisitPing />
      <PortalShell
        open={open}
        withheld={withheld}
        tools={toolsLink(tools)}
        admin={admin}
        team={client.verified ? team : null}
        name={client.firstName}
      >
        <div className="container portal portal-wide">
          <div className="portal-main">
            <Suspense fallback={<PortalLoading />}>{children}</Suspense>
          </div>
        </div>
      </PortalShell>
    </div>
  );
}
