"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/auth-actions";
import { phoneNumber, website } from "@/lib/partners/forms";
import { DOOR, NEED, REQUEST_MAX, ROLES, isNeed, isWork, type DoorRequest, type Role } from "@/lib/portal/doors";
import { doorsState } from "@/lib/portal/home";
import { setRequest } from "@/lib/supabase/admin";
import { getAuthClient, getUser, profileOf } from "@/lib/supabase/auth";

/** «الأبواب»: a new account says what it is. It opens nothing; the director does (/admin/signups). */

const FAILED = "تعذّر إرسال الطلب. حاول مرة أخرى بعد قليل.";

const field = (form: FormData, name: string, max: number) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

/** Only the server writes the request; then a new token, so the pages know there is one. */
async function save(id: string, request: DoorRequest | null) {
  await setRequest(id, request);
  await (await getAuthClient())?.auth.refreshSession();
  revalidateTag("admin-signups");
}

export async function sendRequest(_: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/portal");
  const role = field(form, "role", 20) as Role;
  if (!ROLES.includes(role)) return { error: FAILED };

  const work = field(form, "work", 20);
  const request: DoorRequest = {
    role,
    company: role === "buyer" ? "" : field(form, "company", REQUEST_MAX.company),
    contact: role === "client" || role === "partner" ? field(form, "contact", REQUEST_MAX.contact) : "",
    phone: role === "project" || role === "buyer" ? field(form, "phone", REQUEST_MAX.phone) : "",
    needs: role === "project" ? [...new Set(form.getAll("need").filter(isNeed))] : [],
    more: role === "project" ? field(form, "more", REQUEST_MAX.more) : "",
    work: role === "buyer" && isWork(work) ? work : null,
    link: "",
    at: new Date().toISOString(),
    status: "sent",
    reason: "",
  };
  if (role === "project" && !request.needs.length) return { error: "اختر ما تحتاجه أولًا." };
  if (role === "buyer") {
    const phone = phoneNumber(request.phone);
    const link = website(field(form, "link", REQUEST_MAX.link));
    if (!phone) return { error: "اكتب رقم واتساب صحيحًا لنتواصل معك." };
    if (!request.work) return { error: "اختر أين تعمل." };
    if (link === null) return { error: "الرابط غير صحيح." };
    Object.assign(request, { phone, link });
  } else if (!request.company) {
    return {
      error:
        role === "team"
          ? "اكتب القسم الذي تعمل فيه."
          : role === "project"
            ? "اكتب اسم نشاطك التجاري."
            : "اكتب اسم الشركة لنجد حسابك.",
    };
  }
  if (role === "project" && request.phone.replace(/\D/g, "").length < 8) {
    return { error: "اكتب رقم جوال صحيحًا لنتواصل معك." };
  }

  // Someone who has a place already asks for nothing: their page just shows.
  const state = await doorsState();
  if (state?.kind === "down") return { error: FAILED };
  if (state?.kind === "door") {
    if (!state.verified) return { error: "أكّد بريدك الإلكتروني أولًا." };
    try {
      if (role === "project") await saveLead(request, profileOf(user));
      await save(user.id, request);
    } catch (err) {
      console.error("[doors] request:", err instanceof Error ? err.message : err);
      return { error: FAILED };
    }
  }
  revalidatePath("/portal", "layout");
  return { ok: true };
}

/** A new project is a lead like the contact form's, in the same table. */
async function saveLead(request: DoorRequest, who: { name: string; email: string }) {
  const supabase = await getAuthClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const { error } = await supabase.from("contact_leads").insert({
    name: who.name,
    phone: request.phone,
    email: who.email,
    company: request.company,
    message: [`${DOOR.project.title}: ${request.needs.map((n) => NEED[n].what).join("، ")}`, request.more].filter(Boolean).join("\n"),
    source: "portal-project",
  });
  if (error) throw new Error(error.message);
}

/** «ادخل لوحتك»: they have been told; from now on their own page opens at once. */
export async function enter() {
  const user = await getUser();
  if (!user) redirect("/login?next=/portal");
  const state = await doorsState();
  if (state?.kind !== "opened") redirect("/portal");
  try {
    await save(user.id, null);
  } catch (err) {
    // They are told once more next time.
    console.error("[doors] enter:", err instanceof Error ? err.message : err);
  }
  revalidatePath("/portal", "layout");
  redirect(state.to);
}
