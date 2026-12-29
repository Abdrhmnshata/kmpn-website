"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import type { AdminState } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/admin/auth";
import { listSignups } from "@/lib/supabase/admin";
import { field, website } from "@/lib/partners/forms";
import {
  PARTNERS_TAG,
  addDeal,
  freshPartner,
  saveDeal,
  saveEmails,
  saveOpening,
  saveStage,
  type DealInput,
  type PartnerRow,
} from "@/lib/partners/notion";
import { CURRENCIES, PAYMENTS, SECTIONS, STAGES, type Payment, type Stage } from "@/lib/partners/types";

/** The director's changes to a partner's portal, written to Notion. Each one checks the director again. */

const EMAIL = /^[^\s@,;،<>()]+@[^\s@,;،<>()]+\.[^\s@,;،<>()]+$/;

async function change(slug: string, save: (partner: PartnerRow) => Promise<AdminState>): Promise<AdminState> {
  await requireAdmin({ strict: true });
  try {
    const partner = await freshPartner(slug);
    if (!partner) return { error: "الشريك ده مش موجود في نوشن." };
    const result = await save(partner);
    if (result.ok) {
      revalidateTag(PARTNERS_TAG);
      revalidatePath("/admin", "layout");
    }
    return result;
  } catch (err) {
    console.error("[admin] partner:", err instanceof Error ? err.message : err);
    const status = (err as { status?: number } | null)?.status;
    if (status === 403 || status === 404) return { error: "نوشن رفض التعديل: اتأكد إن KMPN Portal متوصل بالصفحة." };
    return { error: "حصل خطأ ومتحفظش التعديل. جرّب تاني." };
  }
}

export async function addPartnerEmail(slug: string, _: AdminState, form: FormData): Promise<AdminState> {
  const email = field(form, "email", 160).toLowerCase();
  if (!EMAIL.test(email)) return { error: "الإيميل مش مظبوط." };
  return change(slug, async (partner) => {
    if (!partner.emails.includes(email)) await saveEmails(partner, [...partner.emails, email]);
    return { ok: true, message: "اتضاف." };
  });
}

/** The same from «المسجّلين», where the partner is chosen: only an address its owner confirmed. */
export async function linkPartner(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin({ strict: true });
  const slug = field(form, "partner", 200);
  const email = field(form, "email", 160).toLowerCase();
  if (!slug) return { error: "اختار الشريك." };
  const account = (await listSignups().catch(() => null))?.find((s) => s.email === email);
  if (!account?.verified) return { error: "لازم يكون له حساب وأكد إيميله." };
  const result = await addPartnerEmail(slug, {}, form);
  return result.ok ? { ok: true, message: "اتربط، وبابه اتفتح." } : result;
}

export async function removePartnerEmail(slug: string, _: AdminState, form: FormData): Promise<AdminState> {
  const email = field(form, "email", 160).toLowerCase();
  return change(slug, async (partner) => {
    await saveEmails(partner, partner.emails.filter((e) => e !== email));
    return { ok: true, message: "اتشال." };
  });
}

export async function savePartnerOpening(slug: string, _: AdminState, form: FormData): Promise<AdminState> {
  const ticked = new Set(form.getAll("section").map(String));
  return change(slug, async (partner) => {
    await saveOpening(partner, form.get("active") === "1", SECTIONS.filter((s) => ticked.has(s)));
    return { ok: true, message: "اتحفظ." };
  });
}

export async function savePartnerStage(slug: string, clientId: string, _: AdminState, form: FormData): Promise<AdminState> {
  const stage = field(form, "stage") as Stage;
  if (!STAGES.includes(stage)) return { error: "اختار الحالة." };
  return change(slug, async (partner) =>
    (await saveStage(partner, clientId, stage)) ? { ok: true, message: "اتحفظ." } : { error: "العميل ده مش عند الشريك ده." },
  );
}

/** Null for an empty box; NaN when it is not a number from 0 up. */
function amount(form: FormData, name: string) {
  const raw = field(form, name, 20).replace(/,/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

/** `id` empty: a new deal, for a client in the direction the form says. */
export async function savePartnerDeal(slug: string, id: string, _: AdminState, form: FormData): Promise<AdminState> {
  const deal: DealInput = {
    client: field(form, "client", 200),
    store: website(field(form, "store", 500)),
    service: field(form, "service", 300),
    stage: field(form, "stage") as Stage,
    value: amount(form, "value"),
    currency: field(form, "currency"),
    rate: amount(form, "rate"),
    payment: field(form, "payment") as Payment,
  };
  if (!deal.client) return { error: "اكتب اسم العميل." };
  if (deal.store === null) return { error: "رابط الموقع مش مظبوط." };
  if (Number.isNaN(deal.value)) return { error: "قيمة الاتفاق لازم تكون رقم." };
  if (Number.isNaN(deal.rate) || (deal.rate ?? 0) > 100) return { error: "النسبة لازم تكون من 0 لـ 100." };
  if (!STAGES.includes(deal.stage) || !PAYMENTS.includes(deal.payment) || !(CURRENCIES as readonly string[]).includes(deal.currency)) {
    return { error: "راجع الاختيارات." };
  }
  // A commission is owed only once both of its numbers are known.
  if (deal.payment !== "Not due yet" && (deal.value === null || deal.rate === null)) {
    return { error: "اكتب قيمة الاتفاق والنسبة الأول." };
  }
  deal.store ||= null;
  return change(slug, async (partner) => {
    if (!id) await addDeal(partner, field(form, "from") === "partner" ? "partner" : "kmpn", deal);
    else if (!(await saveDeal(partner, id, deal))) return { error: "الترشيح ده مش عند الشريك ده." };
    return { ok: true, message: id ? "اتحفظ." : "اتضاف." };
  });
}
