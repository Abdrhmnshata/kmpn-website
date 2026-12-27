import type { Metadata } from "next";
import { ManageView } from "@/components/solutions/ManageView";
import type { Sharing } from "@/components/solutions/SolutionsBoard";
import type { Access } from "@/components/solutions/TeamAccess";
import { requireAdmin } from "@/lib/admin/auth";
import { teamAccounts } from "@/lib/admin/data";
import { clientChoices } from "@/lib/solutions/clients";
import { clientHref, listSolutions, type Solution } from "@/lib/solutions/registry";
import { listShares } from "@/lib/solutions/shares";
import { listGrants, myTabs } from "@/lib/solutions/team";
import { giveSolution, shareSolution } from "../actions";

export const metadata: Metadata = { title: "إدارة الحلول · كامبين" };

/** The director only: anyone else, on the team too, gets a 404. */
export default async function ManageSolutionsPage() {
  await requireAdmin({ strict: true });
  const registry = await listSolutions();
  const [sharing, access] = await Promise.all([sharingOf(registry.solutions), accessOf()]);
  return <ManageView registry={registry} sharing={sharing} access={access} />;
}

async function accessOf(): Promise<Access | null> {
  try {
    const [members, grants, tabs] = await Promise.all([teamAccounts(), listGrants(), myTabs()]);
    return {
      members: members.map(({ id, name, email }) => ({ id, name, email })),
      tabs: tabs.map(({ id, label, off }) => ({ id, label, off })),
      given: grants.map((g) => `${g.solution} ${g.member}`),
      set: giveSolution,
    };
  } catch (err) {
    console.error("[solutions] team:", err instanceof Error ? err.message : err);
    return null;
  }
}

async function sharingOf(solutions: Solution[]): Promise<Sharing | undefined> {
  try {
    const [clients, shares] = await Promise.all([clientChoices(), listShares()]);
    const shared: Record<string, string[]> = {};
    for (const s of shares) (shared[s.solution] ??= []).push(s.customer);
    return { action: shareSolution, clients, shared, possible: solutions.filter((s) => clientHref(s)).map((s) => s.id) };
  } catch (err) {
    console.error("[solutions] sharing:", err instanceof Error ? err.message : err);
    return undefined;
  }
}
