"use server";

import { accountBySlug, loadCreativeDays } from "@/lib/creative/report";
import { isDay, type DayTotals } from "@/lib/creative/types";
import { CREATIVE } from "@/lib/solutions/registry";
import { mayOpen } from "@/lib/solutions/shares";

/** One creative's days, for a client the report is shared with; only this account's ads can be in them. */
export async function clientCreativeDays(slug: string, from: string, to: string, adIds: string[]): Promise<DayTotals[] | null> {
  const account = await accountBySlug(String(slug));
  if (!account || !(await mayOpen(CREATIVE, account.customerId))) return null;
  const ids = Array.isArray(adIds) ? adIds.filter((id) => typeof id === "string" && /^\d{1,30}$/.test(id)).slice(0, 500) : [];
  return isDay(from) && isDay(to) && ids.length ? loadCreativeDays(account.id, from, to, ids) : null;
}
