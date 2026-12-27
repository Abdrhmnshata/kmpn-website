import "server-only";
import { store } from "@/lib/creative/store";
import { fawryAccounts } from "@/lib/fawry/data";
import type { SolutionChoice } from "@/components/admin/SolutionPicks";
import { CREATIVE, FAWRY, TABS, listSolutions } from "./registry";
import { bare, listShares } from "./shares";
import { listGrants } from "./team";

type Account = { id: string; team: boolean; customers: { id: string; whole: boolean }[] };

/**
 * For the director's list of accounts: the solutions each could have, and
 * which it has. The team may have any; a client's account only one that holds
 * data of a client it is linked to. Nothing to pick when it cannot be read.
 */
export async function solutionChoices(): Promise<(account: Account) => SolutionChoice[]> {
  try {
    const [{ solutions, problem }, grants, shares, creative, fawry] = await Promise.all([
      listSolutions(),
      listGrants(),
      listShares(),
      store().accounts(),
      fawryAccounts(),
    ]);
    const customersWith: Record<string, (string | null)[]> = {
      [CREATIVE]: creative.filter((a) => a.active).map((a) => a.customerId),
      [FAWRY]: (fawry ?? []).map((a) => a.customerId),
    };
    return ({ id, team, customers }) =>
      TABS.flatMap((t) => {
        const mine = customers.filter((c) => customersWith[t.id].includes(bare(c.id)));
        if (!team && !mine.length) return [];
        return [
          {
            id: t.id,
            label: t.label,
            on: grants.some((g) => g.solution === t.id && g.member === id),
            shared: mine.some((c) => c.whole && shares.some((s) => s.solution === t.id && s.customer === bare(c.id))),
            off: !problem && !solutions.find((s) => s.id === t.id)?.onPortal,
          },
        ];
      });
  } catch (err) {
    console.error("[solutions] choices:", err instanceof Error ? err.message : err);
    return () => [];
  }
}
