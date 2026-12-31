import { NO_TERMS, PACKAGES, type Package, type Terms } from "./buyers";
import { FITS, type Feedback, type Fit } from "./types";

/** Reads the partner's two forms; an error is the message to show. Shared by /partner and the local preview. */

export type FormState = { ok?: string; error?: string };

export const field = (form: FormData, name: string, max = 2000) => String(form.get(name) ?? "").trim().slice(0, max);

/** "" and "example.com" are fine too; null when it is not an address. */
export function website(raw: string): string | null {
  if (!raw) return "";
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

export function readFeedback(form: FormData): Feedback | { error: string } {
  const fit = field(form, "fit") as Fit;
  if (!FITS.includes(fit)) return { error: "اختر هل العميل مناسب لكم." };
  return {
    fit,
    text: field(form, "text"),
    services: field(form, "services"),
    times: field(form, "times"),
    at: new Date().toISOString(),
  };
}

/** As typed, with 0-9 for ٠-٩; null when it is not a phone number. */
export function phoneNumber(raw: string): string | null {
  const phone = raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  return /^\+?[\d\s().-]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g, "")) ? phone : null;
}

export type NewReferral = { client: string; phone: string; company: string; service: string; store: string | null };

export function readReferral(form: FormData): NewReferral | { error: string } {
  const client = field(form, "client", 200);
  const company = field(form, "company", 200);
  const phone = phoneNumber(field(form, "phone", 30));
  const service = field(form, "service", 300);
  const store = website(field(form, "store", 500));
  if (!client || !service) return { error: "اكتب اسم العميل وما يحتاجه." };
  if (!company) return { error: "اكتب اسم الشركة." };
  if (phone === null) return { error: "رقم الموبايل غير صحيح." };
  if (store === null) return { error: "رابط الموقع غير صحيح." };
  return { client, phone, company, service, store: store || null };
}

/** A media buyer's opportunity: the same, with the package they expect. */
export function readOpportunity(form: FormData): (NewReferral & { terms: Terms }) | { error: string } {
  const referral = readReferral(form);
  if ("error" in referral) return referral;
  const name = field(form, "package", 40) as Package;
  if (!PACKAGES.includes(name)) return { error: "اختر الباقة الأقرب للعميل." };
  return { ...referral, terms: { ...NO_TERMS, package: name } };
}

/** +20, or an Egyptian mobile written without it. Any other client is KMPN Commerce SA's. */
export const isEgyptian = (phone: string) => /^(?:(?:00)?20\d{8,}|0?1[0125]\d{8})$/.test(phone.replace(/\D/g, ""));

export const NEW_DEAL = { stage: "Under Review", value: null, currency: "EGP", rate: null, payment: "Not due yet" } as const;
