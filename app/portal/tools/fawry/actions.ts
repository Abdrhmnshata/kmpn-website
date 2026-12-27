"use server";

import { fawryAccounts, markedPaidJustNow, setCodeStatus, type WriteResult } from "@/lib/fawry/data";
import { currentClient } from "@/lib/portal/session";
import { FAWRY } from "@/lib/solutions/registry";
import { mayOpen } from "@/lib/solutions/shares";

/**
 * A client marks a code of theirs paid. Written into the team's sheet, and
 * logged under the client's address. Going back to "Pending" is only for a
 * code this same person marked in the last minutes: the sheet's history is
 * not theirs to change.
 */
export async function clientCodeStatus(slug: string, row: number, code: string, to: "Paid" | "Pending"): Promise<WriteResult> {
  const client = await currentClient();
  const account = (await fawryAccounts())?.find((a) => a.slug === slug);
  if (!account || !(await mayOpen(FAWRY, account.customerId))) return "failed";
  if (!Number.isInteger(row) || row < 2 || !/^\w{4,30}$/.test(code)) return "failed";
  if (to === "Pending" ? !(await markedPaidJustNow(account, code, client.email)) : to !== "Paid") return "failed";
  return setCodeStatus(account, row, code, to, client.email);
}
