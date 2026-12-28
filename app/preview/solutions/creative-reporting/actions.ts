"use server";

import { notFound } from "next/navigation";
import { accountBySlug, loadCreativeDays } from "@/lib/creative/report";

/** The preview's copy of the days actions: no sign-in, so it exists only under `next dev`. */
export async function previewDays(slug: string, from: string, to: string, adIds: string[]) {
  if (process.env.NODE_ENV === "production") notFound();
  const account = await accountBySlug(slug);
  return account ? loadCreativeDays(account.id, from, to, adIds) : null;
}

export async function previewSeries(slug: string, from: string, to: string, groups: string[][]) {
  if (process.env.NODE_ENV === "production") notFound();
  const account = await accountBySlug(slug);
  return account ? Promise.all(groups.map((ids) => loadCreativeDays(account.id, from, to, ids))) : null;
}
