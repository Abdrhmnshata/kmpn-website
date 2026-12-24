"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NEW_DEAL, readFeedback, readReferral, type FormState } from "@/lib/partners/forms";
import { getPartner, saveFeedback, saveReferral } from "@/lib/partners/local";

/** The preview's forms. They save next to the preview's data, never in Notion (lib/partners/local.ts). */

export async function sendFeedback(slug: string, clientId: string, _: FormState, form: FormData): Promise<FormState> {
  const feedback = readFeedback(form);
  if ("error" in feedback) return feedback;
  const partner = await getPartner(slug);
  if (!partner?.clients.some((c) => c.id === clientId)) return { error: "هذا العميل غير متاح لحسابك." };
  await saveFeedback(slug, clientId, feedback);
  revalidatePath(`/preview/partner/${slug}`);
  return { ok: "وصلنا ردكم. سنراجعه ونتواصل مع العميل." };
}

export async function referClient(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const referral = readReferral(form);
  if ("error" in referral) return referral;
  const partner = await getPartner(slug);
  if (!partner?.sections.includes("referrals")) return { error: "هذا القسم غير متاح لحسابك." };
  await saveReferral(slug, { id: randomUUID(), from: "partner", ...NEW_DEAL, ...referral });
  revalidatePath(`/preview/partner/${slug}`);
  return { ok: `وصلنا ترشيحكم: ${referral.client}.` };
}
