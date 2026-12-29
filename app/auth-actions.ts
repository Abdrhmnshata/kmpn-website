"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { getAuthClient, getUser, profileOf, GREETING_COOKIE } from "@/lib/supabase/auth";
import {
  addComment,
  commentTarget,
  createTicket,
  editResourceText,
  getPortalData,
  removeResourceFile,
  sendResource,
  threadsTag,
} from "@/lib/portal/notion";
import { COMMENT_MAX, RESOURCE_FILES_PER_SEND, RESOURCE_TEXT_MAX, isCommentKind } from "@/lib/portal/format";
import { isPrivatePath } from "@/lib/auth-paths";
import { homeOf } from "@/lib/hr/me";
import { commentSubject, deliveriesOf } from "@/lib/portal/client-deliveries";

export type FormState = {
  ok?: boolean;
  error?: string;
  /** Step of a multi-step form (the email-code login). */
  step?: "code";
  email?: string;
  message?: string;
  /** What was typed, so a form refills after an error (React 19 resets
   *  forms once their action returns). Never includes passwords. */
  values?: Record<string, string>;
};

const OFF = "خدمة الحسابات غير مفعّلة حاليًا. راسلنا على a@kmpn.agency.";

const clean = (v: FormDataEntryValue | null, max = 200) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Only same-site portal paths are allowed as a post-login destination. */
const safeNext = (v: FormDataEntryValue | null) => {
  const next = clean(v, 300);
  return isPrivatePath(next) ? next : "/portal";
};

/** After signing in: the page asked for; with none, KMPN's own people go to their HR page. */
const landing = async (v: FormDataEntryValue | null, email: string) => {
  const next = safeNext(v);
  return next === "/portal" ? homeOf(email) : next;
};

async function origin() {
  const h = await headers();
  const fromHeader = h.get("origin");
  if (fromHeader) return fromHeader;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "kmpn.agency";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Supabase's English errors, in the site's Arabic. */
function arabic(error: { message?: string; code?: string; status?: number }): string {
  const m = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
  console.warn("[auth]", error.status, error.code, error.message);
  // Order matters: "Signups not allowed for otp" must not read as a bad code.
  if (m.includes("signups not allowed") || m.includes("otp_disabled") || m.includes("user not found"))
    return "لا يوجد حساب بهذا البريد. أنشئ حسابًا أولًا.";
  if (m.includes("invalid login") || m.includes("invalid_credentials"))
    return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  if (m.includes("not confirmed") || m.includes("email_not_confirmed"))
    return "أكّد بريدك الإلكتروني أولًا من الرسالة التي أرسلناها لك.";
  if (m.includes("expired") || m.includes("otp") || m.includes("token"))
    return "الكود غير صحيح أو انتهت صلاحيته. اطلب كودًا جديدًا.";
  if (m.includes("rate") || error.status === 429)
    return "طلبات كثيرة في وقت قصير. انتظر دقائق ثم حاول مرة أخرى.";
  if (m.includes("weak") || m.includes("password should"))
    return "كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل.";
  return "حدثت مشكلة. حاول مرة أخرى.";
}

/* -------------------------------------------------------------- signup ---- */

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  if (clean(form.get("website"))) return { ok: true };

  const name = clean(form.get("name"), 120);
  const company = clean(form.get("company"), 160);
  const phone = clean(form.get("phone"), 40);
  const email = clean(form.get("email"), 160).toLowerCase();
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";

  const fail = (error: string): FormState => ({ error, values: { name, company, phone, email } });

  if (!name) return fail("اكتب اسمك.");
  if (!EMAIL_RE.test(email)) return fail("اكتب بريدًا إلكترونيًا صحيحًا.");
  if (password.length < 8) return fail("كلمة المرور 8 أحرف على الأقل.");

  const supabase = await getAuthClient();
  if (!supabase) return fail(OFF);

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: name, company, phone },
      emailRedirectTo: `${await origin()}/auth/callback?next=/portal`,
    },
  });
  if (error) return fail(arabic(error));
  revalidateTag("admin-signups"); // the director sees the new account at once

  // Email confirmation on: no session until the link is clicked.
  if (!data.session) return { ok: true, email };
  redirect("/portal");
}

/** The confirmation message again, for someone signed in with an address not confirmed yet. */
export async function resendConfirmation(): Promise<FormState> {
  const user = await getUser();
  if (!user?.email) redirect("/login");
  if (user.email_confirmed_at) redirect("/portal");
  const supabase = await getAuthClient();
  if (!supabase) return { error: OFF };
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: user.email,
    options: { emailRedirectTo: `${await origin()}/auth/callback?next=/portal` },
  });
  return error ? { error: arabic(error) } : { ok: true };
}

/* --------------------------------------------------------------- login ---- */

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = clean(form.get("email"), 160).toLowerCase();
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const fail = (error: string): FormState => ({ error, values: { email } });
  if (!EMAIL_RE.test(email) || !password) return fail("اكتب البريد الإلكتروني وكلمة المرور.");

  const supabase = await getAuthClient();
  if (!supabase) return fail(OFF);

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return fail(arabic(error));
  redirect(await landing(form.get("next"), email));
}

/** Step 1 of the password-less login: email the client a one-time code. */
export async function sendCode(_: FormState, form: FormData): Promise<FormState> {
  const email = clean(form.get("email"), 160).toLowerCase();
  const fail = (error: string): FormState => ({ error, email, values: { email } });
  if (!EMAIL_RE.test(email)) return fail("اكتب بريدًا إلكترونيًا صحيحًا.");

  const supabase = await getAuthClient();
  if (!supabase) return fail(OFF);

  const next = safeNext(form.get("next"));
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return fail(arabic(error));
  return { step: "code", email };
}

/** Step 2: check the code from the email. */
export async function verifyCode(_: FormState, form: FormData): Promise<FormState> {
  const email = clean(form.get("email"), 160).toLowerCase();
  // Digits only, then length: a pasted "7 1 3 3 3 0 3 0" keeps all eight.
  const code = clean(form.get("code"), 40).replace(/\D/g, "").slice(0, 10);
  if (!EMAIL_RE.test(email)) return { error: "اكتب بريدًا إلكترونيًا صحيحًا." };
  if (code.length < 6) return { step: "code", email, error: "اكتب الكود كاملًا." };

  const supabase = await getAuthClient();
  if (!supabase) return { error: OFF };

  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) return { step: "code", email, error: arabic(error) };
  redirect(await landing(form.get("next"), email));
}

export async function sendPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const email = clean(form.get("email"), 160).toLowerCase();
  const fail = (error: string): FormState => ({ error, values: { email } });
  if (!EMAIL_RE.test(email)) return fail("اكتب بريدًا إلكترونيًا صحيحًا.");

  const supabase = await getAuthClient();
  if (!supabase) return fail(OFF);

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent("/portal/account?reset=1")}`,
  });
  // Same answer whether or not the address has an account.
  if (error && error.status === 429) return fail(arabic(error));
  return { ok: true, email };
}

export async function signOut() {
  const supabase = await getAuthClient();
  await supabase?.auth.signOut();
  (await cookies()).delete(GREETING_COOKIE);
  redirect("/");
}

/* ------------------------------------------------------------- account ---- */

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  const name = clean(form.get("name"), 120);
  const company = clean(form.get("company"), 160);
  const phone = clean(form.get("phone"), 40);
  const fail = (error: string): FormState => ({ error, values: { name, company, phone } });
  if (!name) return fail("اكتب اسمك.");

  const supabase = await getAuthClient();
  if (!supabase) return fail(OFF);

  const { error } = await supabase.auth.updateUser({ data: { full_name: name, company, phone } });
  if (error) return fail(arabic(error));
  // Pages read the name from the access token, so get one that carries it.
  await supabase.auth.refreshSession();
  revalidateTag("admin-signups");
  (await cookies()).set(GREETING_COOKIE, encodeURIComponent(name.split(/\s+/)[0]), {
    path: "/",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30,
  });
  revalidatePath("/portal", "layout");
  return { ok: true, message: "تم حفظ بياناتك." };
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  if (password.length < 8) return { error: "كلمة المرور 8 أحرف على الأقل." };

  const supabase = await getAuthClient();
  if (!supabase) return { error: OFF };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: arabic(error) };
  return { ok: true, message: "تم تغيير كلمة المرور." };
}

/* ------------------------------------------------------------- support ---- */

export async function openTicket(_: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/portal/support");
  const profile = profileOf(user);

  const subject = clean(form.get("subject"), 200);
  const message = clean(form.get("message"), 4000);
  const fail = (error: string): FormState => ({ error, values: { subject, message } });
  if (!subject || !message) return fail("اكتب عنوان المشكلة وتفاصيلها.");
  if (!profile.verified) return fail("أكّد بريدك الإلكتروني أولًا.");

  const ok = await createTicket({ email: profile.email, name: profile.name, subject, message });
  if (!ok) return fail("تعذّر إرسال التذكرة الآن. راسلنا على a@kmpn.agency.");
  revalidateTag("admin-tickets");
  revalidatePath("/portal", "layout");
  return { ok: true, message: "تم استلام تذكرتك، وسيرد عليك فريقنا قريبًا." };
}

/* ----------------------------------------------------------- comments ---- */

/** A client's comment on one of their projects, deliverables, resources, meetings or library pieces. */
export async function commentOnItem(_: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/portal");
  const profile = profileOf(user);

  const kind = clean(form.get("kind"), 20);
  const id = clean(form.get("item"), 64);
  const message = clean(form.get("message"), COMMENT_MAX);
  const fail = (error: string): FormState => ({ error, values: { message } });
  if (!message) return fail("اكتب تعليقك أولًا.");
  if (!profile.verified) return fail("أكّد بريدك الإلكتروني أولًا.");

  // Only one of this client's own rows can take a comment.
  const target = isCommentKind(kind) ? commentTarget(await getPortalData(profile.email), kind, id) : null;
  if (!target) return fail("هذا العنصر غير متاح لحسابك.");

  const ok = await addComment({ pageId: target.id, name: profile.name, email: profile.email, message });
  if (!ok) return fail("تعذّر إرسال التعليق الآن. راسلنا على a@kmpn.agency.");
  revalidateTag(threadsTag(target.id));
  return { ok: true, message: "وصل تعليقك لفريق كامبين، وسيظهر ردهم هنا." };
}

/* ---------------------------------------------------------- resources ---- */

const UUID_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

/** The upload ids the browser got from /api/portal/resource-file, as JSON. */
function uploadsFrom(raw: FormDataEntryValue | null): { id: string; name: string }[] | null {
  if (typeof raw !== "string" || !raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list) || list.length > RESOURCE_FILES_PER_SEND) return null;
    const out: { id: string; name: string }[] = [];
    for (const item of list) {
      const { id, name } = (item ?? {}) as { id?: unknown; name?: unknown };
      if (typeof id !== "string" || !UUID_RE.test(id) || typeof name !== "string") return null;
      out.push({ id, name: name.trim().slice(0, 200) || "file" });
    }
    return out;
  } catch {
    return null;
  }
}

/** What a client sends for one of their resource rows: files (already in Notion's storage), a link, a note. */
export async function sendResourceFiles(_: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/portal/resources");
  const profile = profileOf(user);

  const resourceId = clean(form.get("resource"), 64);
  const note = clean(form.get("note"), 1500);
  const link = clean(form.get("link"), 1000);
  const uploads = uploadsFrom(form.get("uploads"));
  const fail = (error: string): FormState => ({ error, values: { note, link } });
  if (!profile.verified) return fail("أكّد بريدك الإلكتروني أولًا.");
  if (!uploads) return fail("تعذّر قراءة الملفات. أعد اختيارها وحاول مرة أخرى.");
  let url: URL | null = null;
  if (link) {
    try {
      url = new URL(link);
    } catch {
      url = null;
    }
    if (!url || !["https:", "http:"].includes(url.protocol)) {
      return fail("الرابط غير صحيح. انسخه كاملًا، يبدأ بـ https://");
    }
  }
  if (!uploads.length && !url) return fail("أرفق ملفًا أو ضع رابطًا.");

  // Only one of this client's own rows.
  const data = await getPortalData(profile.email);
  if (!data.resources.some((r) => r.id === resourceId)) return fail("هذا الطلب غير متاح لحسابك.");

  const ok = await sendResource({
    resourceId,
    uploads,
    link: url ? url.toString() : null,
    note,
    name: profile.name,
    email: profile.email,
  });
  if (!ok) return fail("تعذّر الإرسال الآن. حاول مرة أخرى، أو راسلنا على a@kmpn.agency.");
  // The row's new status shows at once, and the note among its comments.
  revalidateTag(threadsTag(resourceId));
  revalidateTag("portal-data");
  revalidatePath("/portal", "layout");
  return { ok: true, message: "وصل ما أرسلته لفريق كامبين، وسنراجعه ونحدّث حالة الطلب." };
}

/** The client rewrites the text of one of their resource rows (its Description in Notion). */
export async function editResource(_: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/portal/resources");
  const profile = profileOf(user);

  const resourceId = clean(form.get("resource"), 64);
  const raw = form.get("text");
  const text = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n").trim() : "";
  const start = form.get("before");
  const before = typeof start === "string" ? start : "";
  const fail = (error: string): FormState => ({ error, values: { text, before } });
  if (!profile.verified) return fail("أكّد بريدك الإلكتروني أولًا.");
  if (text.length > RESOURCE_TEXT_MAX) return fail("النص أطول من المسموح. اختصره، أو أرفقه في ملف.");

  // Only one of this client's own rows, in a database with a text column.
  const data = await getPortalData(profile.email);
  if (!data.resources.some((r) => r.id === resourceId && r.hasText)) return fail("هذا المورد غير متاح لحسابك.");

  const done = await editResourceText({ resourceId, before, text, name: profile.name, email: profile.email });
  if (done.result === "failed") return fail("تعذّر حفظ التعديل الآن. حاول مرة أخرى، أو راسلنا على a@kmpn.agency.");
  if (done.result === "changed") {
    // Shown with what the client typed; saving again then replaces the team's newer text.
    revalidateTag("portal-data");
    return {
      error: "غيّر فريقنا هذا النص بعد أن فتحت الصفحة. راجع نصهم الحالي، ثم احفظ نصك إن أردت استبداله.",
      values: { text, before: done.current, current: done.current },
    };
  }
  revalidateTag(threadsTag(resourceId));
  revalidateTag("portal-data");
  revalidatePath("/portal", "layout");
  return { ok: true, message: "حُفظ تعديلك، ووصل لفريق كامبين." };
}

/** The client takes one file off one of their resource rows; what they owe us goes back to review. */
export async function removeResourceFileAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/portal/resources");
  const profile = profileOf(user);
  if (!profile.verified) return { error: "أكّد بريدك الإلكتروني أولًا." };

  const resourceId = clean(form.get("resource"), 64);
  const name = clean(form.get("name"), 300);
  const index = Number(clean(form.get("index"), 4));
  if (!name || !Number.isInteger(index) || index < 0) return { error: "تعذّر تحديد الملف. حدّث الصفحة وحاول مرة أخرى." };

  const data = await getPortalData(profile.email);
  if (!data.resources.some((r) => r.id === resourceId)) return { error: "هذا الطلب غير متاح لحسابك." };

  const result = await removeResourceFile({
    resourceId,
    index,
    name,
    from: { name: profile.name, email: profile.email },
  });
  if (result === "failed") return { error: "تعذّر حذف الملف الآن. حاول مرة أخرى." };
  revalidateTag(threadsTag(resourceId));
  revalidateTag("portal-data");
  revalidatePath("/portal", "layout");
  return { ok: true, message: result === "gone" ? "الملف محذوف بالفعل." : "حُذف الملف، وأُبلغ فريقنا بالتعديل." };
}

/**
 * A comment on one of the client's deliverables (lib/portal/client-deliveries.ts):
 * on its own Notion page when it has one the integration can open, else a
 * support ticket the team answers, with a comment on it that tags them.
 */
export async function commentOnDelivery(_: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/portal/deliverables");
  const profile = profileOf(user);

  const key = clean(form.get("delivery"), 64);
  const message = clean(form.get("message"), 1800);
  const fail = (error: string): FormState => ({ error, values: { message } });
  if (!message) return fail("اكتب تعليقك أولًا.");
  if (!profile.verified) return fail("أكّد بريدك الإلكتروني أولًا.");

  // Only one of this client's own deliverables can take a comment.
  const data = await getPortalData(profile.email);
  const item = deliveriesOf(data).find((d) => d.key === key);
  if (!item) return fail("هذا التسليم غير متاح لحسابك.");

  const from = { name: profile.name, email: profile.email };
  if (item.page && (await addComment({ pageId: item.page, ...from, message }))) {
    revalidateTag(threadsTag(item.page));
  } else {
    const ticket = await createTicket({ ...from, subject: commentSubject(item), message });
    if (!ticket) return fail("تعذّر إرسال التعليق الآن. راسلنا على a@kmpn.agency.");
    await addComment({ pageId: ticket, ...from, message, hint: "↩ الرد على العميل يُكتب في خانة Reply في الصفحة دي." });
  }
  revalidateTag("delivery-comments");
  revalidatePath("/portal/deliverables", "layout");
  return { ok: true, message: "وصل تعليقك لفريق كامبين، وسيظهر ردهم هنا." };
}
