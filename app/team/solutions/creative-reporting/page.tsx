import type { Metadata } from "next";
import { AccountsView } from "@/components/creative/AccountsView";
import { CREATIVE } from "@/lib/solutions/registry";
import { requireSolution } from "@/lib/solutions/team";
import { MetaError, listMetaAccounts } from "@/lib/creative/meta";
import { loadAccounts } from "@/lib/creative/report";
import { StoreError } from "@/lib/creative/store";
import { addDays, yesterdayIn } from "@/lib/creative/types";
import { clientChoices } from "@/lib/solutions/clients";
import { addAccount } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Creative reporting · فريق كامبين" };

const HOME = "/team/solutions";
/** How far back a new account's history starts, unless the director picks a day. */
const HISTORY_DAYS = 90;

export default async function CreativeAccountsPage() {
  const me = await requireSolution(CREATIVE, `${HOME}/creative-reporting`);
  let accounts;
  try {
    accounts = await loadAccounts();
  } catch (err) {
    if (err instanceof StoreError && err.reason === "setup") return <AccountsView accounts={[]} home={HOME} setup />;
    throw err;
  }
  if (!me.admin) return <AccountsView accounts={accounts} home={HOME} />;

  try {
    const have = new Set(accounts.map((a) => a.account.metaId));
    const [all, clients] = await Promise.all([listMetaAccounts(), clientChoices()]);
    const free = all.filter((a) => !have.has(a.metaId));
    const since = addDays(yesterdayIn("Africa/Cairo"), 1 - HISTORY_DAYS);
    return (
      <AccountsView accounts={accounts} home={HOME} add={free.length ? { action: addAccount, accounts: free, clients, since } : undefined} />
    );
  } catch (err) {
    console.error("[creative] ad accounts:", err instanceof Error ? err.message : err);
    return <AccountsView accounts={accounts} home={HOME} addProblem={err instanceof MetaError ? err.reason : "failed"} />;
  }
}
