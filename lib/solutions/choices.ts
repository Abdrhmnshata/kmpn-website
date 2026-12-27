import "server-only";
import { store } from "@/lib/creative/store";
import { fawryAccounts } from "@/lib/fawry/data";
import type { SolutionChoice } from "@/components/admin/SolutionPicks";
import { CLIENT_LABEL, CREATIVE, FAWRY, TABS, listSolutions } from "./registry";
import { bare, listShares } from "./shares";
import { listGrants } from "./team";

type Account = { id: string; team: boolean; customers: { id: string; whole: boolean }[] };

type Choices = {
  /** The solutions an account could have, and which it has. */
  of: (account: Account) => SolutionChoice[];
  /** The ones that hold a client's data: what an account could have once it is linked to it. */
  ofClient: (customer: string) => Omit<SolutionChoice, "on">[];
  /** What an account was given, seen or not. */
  given: (account: string) => string[];
};

/**
 * For the director's list of accounts. The team may have any solution, by its
 * name there; a client's account only one that holds data of a client it is
 * linked to, by the name in the client's menu. Nothing to pick when it cannot
 * be read.
 */
export async function solutionChoices(): Promise<Choices> {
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
    const holds = (solution: string, customer: string) => customersWith[solution].includes(bare(customer));
    const isShared = (solution: string, customer: string) =>
      shares.some((s) => s.solution === solution && s.customer === bare(customer));
    const isOff = (solution: string) => !problem && !solutions.find((s) => s.id === solution)?.onPortal;
    return {
      of: ({ id, team, customers }) =>
        TABS.flatMap((t) => {
          const mine = customers.filter((c) => holds(t.id, c.id));
          if (!team && !mine.length) return [];
          return [
            {
              id: t.id,
              label: team ? t.label : (CLIENT_LABEL[t.id] ?? t.label),
              on: grants.some((g) => g.solution === t.id && g.member === id),
              shared: mine.some((c) => c.whole && isShared(t.id, c.id)),
              off: isOff(t.id),
            },
          ];
        }),
      ofClient: (customer) =>
        TABS.filter((t) => holds(t.id, customer)).map((t) => ({
          id: t.id,
          label: CLIENT_LABEL[t.id] ?? t.label,
          shared: isShared(t.id, customer),
          off: isOff(t.id),
        })),
      given: (account) => grants.filter((g) => g.member === account).map((g) => g.solution),
    };
  } catch (err) {
    console.error("[solutions] choices:", err instanceof Error ? err.message : err);
    return { of: () => [], ofClient: () => [], given: () => [] };
  }
}
