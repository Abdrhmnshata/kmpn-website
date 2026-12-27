import type { Metadata } from "next";
import { SolutionsShell } from "@/components/solutions/SolutionsShell";
import { requireTeam, teamMember } from "@/lib/admin/auth";
import { myTabs } from "@/lib/solutions/team";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "حلول كامبين · فريق كامبين" };

const HOME = "/team/solutions";

/**
 * «حلول كامبين»: the tabs around every solution. Each page under it checks
 * again who is asking (lib/solutions/team.ts, requireSolution).
 */
export default async function SolutionsLayout({ children }: { children: React.ReactNode }) {
  await requireTeam(HOME);
  const [me, tabs] = await Promise.all([teamMember(), myTabs()]);
  return (
    <SolutionsShell
      tabs={[
        ...tabs.map((t) => ({ href: `${HOME}/${t.path}`, label: t.label, off: t.off })),
        ...(me?.admin ? [{ href: `${HOME}/manage`, label: "الإدارة", manage: true }] : []),
      ]}
    >
      {children}
    </SolutionsShell>
  );
}
