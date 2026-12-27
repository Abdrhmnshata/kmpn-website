"use server";

import type { WriteResult } from "@/lib/fawry/codes";
import { fawryAccounts, setCodeStatus } from "@/lib/fawry/data";
import { currentClient } from "@/lib/portal/session";
import { FAWRY } from "@/lib/solutions/registry";
import { mayOpen } from "@/lib/solutions/shares";

/**
 * A client marks a code of theirs paid, under their own name. Taking it back is
 * only for the same person, in the minutes after: the record is not theirs to
 * change.
 */
export async function clientCodeStatus(slug: string, id: number, to: "Paid" | "Pending"): Promise<WriteResult> {
  const client = await currentClient();
  const account = (await fawryAccounts())?.find((a) => a.slug === slug);
  if (!account || !(await mayOpen(FAWRY, account.customerId))) return "failed";
  if (!Number.isSafeInteger(id) || (to !== "Paid" && to !== "Pending")) return "failed";
  return setCodeStatus(account, id, to, { email: client.email, name: client.name }, true);
}
