"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import type { AdminState } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/admin/auth";
import { WORK } from "@/lib/portal/doors";
import { listSignups } from "@/lib/supabase/admin";
import { PACKAGES, type Package, type Terms } from "@/lib/partners/buyers";
import { field, website } from "@/lib/partners/forms";
import {
  PARTNERS_TAG,
  addBuyer,
  addDeal,
  freshPartner,
  holderOf,
  saveDeal,
  saveEmails,
  saveOpening,
  saveStage,
  type DealInput,
  type PartnerRow,
} from "@/lib/partners/notion";
import { buyerRates } from "@/lib/partners/rates";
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

/** Yes to a media buyer from «المسجّلين»: their own row in Notion, open for the address they confirmed. */
export async function approveBuyer(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin({ strict: true });
  const name = field(form, "name", 120);
  if (!name) return { error: "اكتب اسمه." };
  try {
    const id = field(form, "id", 60);
    const account = (await listSignups())?.find((s) => s.id === id);
    if (!account?.verified) return { error: "لازم يكون له حساب وأكد إيميله." };
    const { request } = account;
    if (request?.role !== "buyer") return { error: "الطلب اتغيّر. حدّث الصفحة." };
    const holder = await holderOf(account.email);
    if (holder && !(holder.kind === "buyer" && holder.active)) return { error: `الإيميل ده موجود عند «${holder.name}» في جدول Partners. راجعه على نوشن الأول.` };
    if (!holder) {
      const about = [`واتساب: ${request.phone}`, request.work ? `بيشتغل: ${WORK[request.work]}` : "", request.link ? `أعماله: ${request.link}` : ""];
      await addBuyer({ slug: `mb-${account.id.slice(0, 8)}`, name, email: account.email, about: about.filter(Boolean) });
    }
    revalidateTag(PARTNERS_TAG);
    revalidatePath("/admin", "layout");
    return { ok: true, message: "اتضاف، وصفحته اتفتحت." };
  } catch (err) {
    console.error("[admin] media buyer:", err instanceof Error ? err.message : err);
    // Notion refuses a row whose column is missing.
    if ((err as { status?: number } | null)?.status === 400) return { error: "نوشن رفض الصف: اتأكد إن جدول Partners فيه عمود Type." };
    return { error: "حصل خطأ ومتأكدناش إنه اتضاف. بص على جدول Partners في نوشن قبل ما تجرّب تاني." };
  }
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
    await saveOpening(partner, form.get("active") === "1", SECTIONS.filter((s) => (partner.kind === "buyer" ? s === "referrals" : ticked.has(s))));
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

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What a media buyer's commission is counted from; null when a day or the package is not right. */
function readTerms(form: FormData): Terms | null {
  const day = (name: string) => field(form, name, 10) || null;
  const terms: Terms = {
    package: (field(form, "package", 40) || null) as Package | null,
    launch: day("launch"),
    installments: form.get("installments") === "1",
    lastPaid: day("lastPaid"),
  };
  const right = (d: string | null) => d === null || (DAY.test(d) && !Number.isNaN(Date.parse(d)));
  return right(terms.launch) && right(terms.lastPaid) && (terms.package === null || PACKAGES.includes(terms.package)) ? terms : null;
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
  deal.store ||= null;
  return change(slug, async (partner) => {
    const buyer = partner.kind === "buyer";
    if (buyer) {
      const terms = readTerms(form);
      if (!terms) return { error: "راجع الباقة والتواريخ." };
      deal.terms = terms;
      if (terms.package) deal.rate ??= buyerRates()[terms.package];
    }
    // A commission is owed only once both of its numbers are known.
    if (deal.payment !== "Not due yet" && (deal.value === null || deal.rate === null)) {
      return { error: "اكتب قيمة الاتفاق والنسبة الأول." };
    }
    if (!id) await addDeal(partner, buyer || field(form, "from") === "partner" ? "partner" : "kmpn", deal);
    else if (!(await saveDeal(partner, id, deal))) return { error: "الترشيح ده مش عند الشريك ده." };
    return { ok: true, message: id ? "اتحفظ." : "اتضاف." };
  });
}
