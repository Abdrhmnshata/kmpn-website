"use server";

import { after } from "next/server";
import { FAWRY } from "@/lib/solutions/registry";
import { requireSolution } from "@/lib/solutions/team";
import { isDay } from "@/lib/creative/types";
import { CODE_STATES, PLATFORMS, isCode, plain, type AddResult, type CodeState, type NewCode, type SafeResult, type WriteResult } from "@/lib/fawry/codes";
import { tellNewCode } from "@/lib/fawry/alerts";
import { addCode, deleteCode, fawryAccounts, setCodeStatus, setCounted, setSafe } from "@/lib/fawry/data";

/** What the team's buttons on the Fawry codes do. Each change is logged under the person's address. */

const MAX = 10_000_000;
const YEAR = 366 * 864e5;

async function open(slug: string) {
  const { profile } = await requireSolution(FAWRY, `/team/solutions/fawry/${slug}`);
  const account = (await fawryAccounts())?.find((a) => a.slug === slug);
  return account ? { who: { email: profile.email, name: profile.name }, account } : null;
}

export async function newCode(slug: string, c: NewCode): Promise<AddResult> {
  const at = await open(slug);
  if (!at) return "failed";
  const code = plain(String(c?.code ?? ""));
  if (!isCode(code)) return "code";
  const amount = c.amount;
  if (typeof amount !== "number" || !(amount > 0 && amount <= MAX)) return "amount";
  if (!isDay(c.day) || Math.abs(Date.parse(c.day) - Date.now()) > YEAR) return "day";
  const platform = PLATFORMS.find((p) => p === c.platform);
  if (!platform) return "failed";
  const added = { code, amount, day: c.day, platform };
  const result = await addCode(at.account, added, at.who);
  if (result === "ok") after(() => tellNewCode(at.account, added));
  return result;
}

export async function codeStatus(slug: string, id: number, to: CodeState): Promise<WriteResult> {
  const at = await open(slug);
  if (!at || !Number.isSafeInteger(id) || !CODE_STATES.includes(to)) return "failed";
  return setCodeStatus(at.account, id, to, at.who);
}

export async function safeBalance(slug: string, value: number | null): Promise<SafeResult> {
  const at = await open(slug);
  if (!at) return "failed";
  if (value !== null && !(typeof value === "number" && value > 0 && value <= MAX)) return "amount";
  return setSafe(at.account, value, at.who);
}

export async function countedBalance(slug: string, value: number | null): Promise<SafeResult> {
  const at = await open(slug);
  if (!at) return "failed";
  if (value !== null && !(typeof value === "number" && value >= 0 && value <= MAX)) return "amount";
  return setCounted(at.account, value, at.who);
}

export async function removeCode(slug: string, id: number): Promise<WriteResult> {
  const at = await open(slug);
  return at && Number.isSafeInteger(id) ? deleteCode(at.account, id, at.who) : "failed";
}
