import type { Metadata } from "next";
import { SolutionsView } from "@/components/solutions/SolutionsView";
import type { Sharing } from "@/components/solutions/SolutionsBoard";
import { isAdminEmail, requireTeam } from "@/lib/admin/auth";
import { clientChoices } from "@/lib/solutions/clients";
import { clientHref, listSolutions, type Solution } from "@/lib/solutions/registry";
import { listShares } from "@/lib/solutions/shares";
import { shareSolution } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "حلول كامبين · فريق كامبين" };

/** «حلول كامبين»: for KMPN's team and the director; a client gets a 404. */
export default async function SolutionsPage() {
  const me = await requireTeam("/team/solutions");
  const registry = await listSolutions();
  // Who a solution is shared with is management's: the team's page is not even sent it.
  const sharing = me.verified && isAdminEmail(me.email) ? await sharingOf(registry.solutions) : undefined;
  return <SolutionsView registry={registry} base="/team/solutions" sharing={sharing} />;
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
