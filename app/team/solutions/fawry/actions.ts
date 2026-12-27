"use server";

import { FAWRY } from "@/lib/solutions/registry";
import { requireSolution } from "@/lib/solutions/team";
import { isDay } from "@/lib/creative/types";
import { fawryAccounts, setBase, setCodeStatus, setPlannedSpend, type WriteResult } from "@/lib/fawry/data";

/** What the team's buttons on the Fawry dashboard do. Each change is logged under the person's address. */

const MAX = 10_000_000;

async function open(slug: string) {
  const { profile: me } = await requireSolution(FAWRY, `/team/solutions/fawry/${slug}`);
  const account = (await fawryAccounts())?.find((a) => a.slug === slug);
  return account ? { me, account } : null;
}

export async function codeStatus(slug: string, row: number, code: string, to: "Paid" | "Pending"): Promise<WriteResult> {
  const at = await open(slug);
  if (!at || !Number.isInteger(row) || row < 2 || !/^\w{4,30}$/.test(code) || (to !== "Paid" && to !== "Pending")) return "failed";
  return setCodeStatus(at.account, row, code, to, at.me.email);
}

export async function plannedSpend(slug: string, day: string, was: number | null, to: number | null): Promise<WriteResult> {
  const at = await open(slug);
  const ok = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= MAX);
  if (!at || !isDay(day) || !ok(was) || !ok(to)) return "failed";
  return setPlannedSpend(at.account, day, was, to, at.me.email);
}

export async function restartComparison(slug: string, funded: number, paid: number): Promise<boolean> {
  const at = await open(slug);
  if (!at || ![funded, paid].every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0)) return false;
  try {
    await setBase(at.account, funded, paid, at.me.email);
    return true;
  } catch (err) {
    console.error("[fawry] base:", err instanceof Error ? err.message : err);
    return false;
  }
}
