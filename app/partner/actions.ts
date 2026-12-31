"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { after } from "next/server";
import { NEW_DEAL, isEgyptian, readFeedback, readOpportunity, readReferral, type FormState } from "@/lib/partners/forms";
import { PARTNERS_TAG, addDeal, partnerCard, partnerFor, saveFeedback, type PartnerRow } from "@/lib/partners/notion";
import type { Section } from "@/lib/partners/types";
import { getUser, profileOf, type Profile } from "@/lib/supabase/auth";

/**
 * What a partner sends. An action is a public endpoint, so each one finds the
 * partner again from the signed-in, confirmed address, never from the form.
 */

/** Runs `save` for the signed-in partner, only if this section is open for it. */
async function asPartner(section: Section, save: (partner: PartnerRow, from: Profile) => Promise<FormState>): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/partner");
  const from = profileOf(user);
  try {
    const partner = from.verified ? await partnerFor(from.email) : null;
    if (!partner?.sections.includes(section)) return { error: "هذا القسم غير متاح لحسابك." };
    const result = await save(partner, from);
    if (result.ok) {
      revalidateTag(PARTNERS_TAG);
      revalidatePath("/partner");
    }
    return result;
  } catch (err) {
    console.error("[partners] save:", err instanceof Error ? err.message : err);
    return { error: "تعذّر الحفظ الآن. حاول مرة أخرى، أو راسلنا على a@kmpn.agency." };
  }
}

export async function sendFeedback(clientId: string, _: FormState, form: FormData): Promise<FormState> {
  const feedback = readFeedback(form);
  if ("error" in feedback) return feedback;
  return asPartner("clients", async (partner, from) =>
    (await saveFeedback(partner, clientId, feedback, from))
      ? { ok: "وصلنا ردكم. سنراجعه ونتواصل مع العميل." }
      : { error: "هذا العميل غير متاح لحسابك." },
  );
}

export async function referClient(_: FormState, form: FormData): Promise<FormState> {
  return asPartner("referrals", async (partner, from) => {
    if (partner.kind === "buyer") {
      const opportunity = readOpportunity(form);
      if ("error" in opportunity) return opportunity;
      await addDeal(partner, "partner", { ...NEW_DEAL, ...opportunity, currency: isEgyptian(opportunity.phone) ? "EGP" : "SAR" }, from);
      after(() => partnerCard(partner, true));
      return { ok: `وصلتنا فرصتك: ${opportunity.client}. سجّلناها باسمك.` };
    }
    const referral = readReferral(form);
    if ("error" in referral) return referral;
    await addDeal(partner, "partner", { ...NEW_DEAL, ...referral }, from);
    return { ok: `وصلنا ترشيحكم: ${referral.client}.` };
  });
}
