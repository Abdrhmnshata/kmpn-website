import "server-only";
import { deliveryPlaces } from "@/components/portal/Deliveries";
import type { Code } from "@/lib/fawry/codes";
import { fawryAccounts, waitingCodes, type FawryAccount } from "@/lib/fawry/data";
import { FAWRY } from "@/lib/solutions/registry";
import { bare, mayOpen, myTools, type ClientTool } from "@/lib/solutions/shares";
import { adminClient } from "@/lib/supabase/admin";
import { noticesFrom, type BellNotice, type Notice } from "./notices";
import type { PortalData } from "./notion";
import { currentAccountId, portalData } from "./session";

/** The bell's notices for the signed-in client, and which of them were seen (portal_seen, 0009_notifications.sql). */

/** Codes to pay on these accounts; a failure leaves the other notices standing. */
async function waitingOn(pick: (accounts: FawryAccount[]) => Promise<FawryAccount[]> | FawryAccount[]): Promise<Code[]> {
  try {
    const accounts = await pick((await fawryAccounts()) ?? []);
    return (await Promise.all(accounts.map(waitingCodes))).flat();
  } catch (err) {
    console.error("[notices] codes:", err instanceof Error ? err.message : err);
    return [];
  }
}

const hrefOf = (tools: ClientTool[]) => tools.find((t) => t.solution.id === FAWRY)?.href ?? null;

async function myNotices(): Promise<Notice[]> {
  const [data, tools] = await Promise.all([portalData(), myTools()]);
  const fawry = hrefOf(tools);
  const codes = fawry
    ? await waitingOn(async (all) => {
        const allowed = await Promise.all(all.map((a) => mayOpen(FAWRY, a.customerId)));
        return all.filter((_, i) => allowed[i]);
      })
    : [];
  return noticesFrom(data, codes, fawry, deliveryPlaces(data));
}

/** The same for KMPN looking at a client's portal. Nothing there is marked seen, so nothing counts as new. */
export async function noticesAs(data: PortalData, tools: ClientTool[] = []): Promise<BellNotice[]> {
  const fawry = hrefOf(tools);
  const ids = data.customers.map((c) => bare(c.id));
  const codes = fawry ? await waitingOn((all) => all.filter((a) => a.customerId !== null && ids.includes(a.customerId))) : [];
  return noticesFrom(data, codes, fawry, deliveryPlaces(data)).map((n) => ({ ...n, unread: false }));
}

export async function myBell(): Promise<BellNotice[]> {
  const [list, user] = await Promise.all([myNotices(), currentAccountId()]);
  const db = adminClient();
  if (!list.length || !db || !user) return list.map((n) => ({ ...n, unread: false }));
  const { data, error } = await db.from("portal_seen").select("notice").eq("user_id", user).in("notice", list.map((n) => n.id));
  // Without the table every visit would count the same ones again: better no count.
  if (error) console.error("[notices] seen:", error.message);
  const seen = new Set((data ?? []).map((r) => r.notice as string));
  return list.map((n) => ({ ...n, unread: !error && !seen.has(n.id) }));
}

/** Only notices the account really has are kept. */
export async function markSeen(ids: string[]): Promise<void> {
  const [list, user] = await Promise.all([myNotices(), currentAccountId()]);
  const mine = list.filter((n) => ids.includes(n.id));
  const db = adminClient();
  if (!mine.length || !db || !user) return;
  const { error } = await db
    .from("portal_seen")
    .upsert(mine.map((n) => ({ user_id: user, notice: n.id })), { onConflict: "user_id,notice", ignoreDuplicates: true });
  if (error) console.error("[notices] mark:", error.message);
}
