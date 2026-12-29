"use client";

import { useActionState } from "react";
import { Field, Notice, Submit, TextArea } from "@/components/portal/FormBits";
import type { FormState } from "@/lib/partners/forms";
import { FIT_LABEL } from "@/lib/partners/labels";
import { FITS, type Feedback } from "@/lib/partners/types";

export type PartnerAction = (state: FormState, form: FormData) => Promise<FormState>;

export function FeedbackForm({ action, feedback }: { action: PartnerAction; feedback: Feedback | null }) {
  const [state, send] = useActionState(action, {});
  return (
    // The key puts the saved answers back after React resets the form.
    <form action={send} className="p-form" key={feedback?.at ?? "new"}>
      <fieldset className="pt-fit">
        <legend>هل العميل مناسب لكم؟</legend>
        {FITS.map((f) => (
          <label key={f}>
            <input type="radio" name="fit" value={f} defaultChecked={feedback?.fit === f} required />
            <span>{FIT_LABEL[f]}</span>
          </label>
        ))}
      </fieldset>
      <TextArea label="رأيكم في العميل" name="text" rows={4} maxLength={2000} defaultValue={feedback?.text} />
      <Field label="الخدمات المناسبة" name="services" maxLength={2000} defaultValue={feedback?.services} />
      <Field label="مواعيد الاجتماع المناسبة لكم" name="times" maxLength={2000} defaultValue={feedback?.times} />
      <Notice error={state.error} message={state.ok} />
      <Submit pending="جارٍ الحفظ…">{feedback ? "تحديث الرد" : "إرسال الرد"}</Submit>
    </form>
  );
}

export function ReferForm({ action }: { action: PartnerAction }) {
  const [state, send] = useActionState(action, {});
  return (
    <form action={send} className="p-form">
      <div className="pt-fields">
        <Field label="اسم العميل" name="client" maxLength={200} required />
        <Field label="رقم موبايل العميل" name="phone" type="tel" dir="ltr" maxLength={30} required />
        <Field label="اسم الشركة" name="company" maxLength={200} required />
        <Field label="الموقع (اختياري)" name="store" dir="ltr" placeholder="example.com" maxLength={500} />
      </div>
      <Field label="ماذا يحتاج؟" name="service" maxLength={300} required />
      <Notice error={state.error} message={state.ok} />
      <Submit pending="جارٍ الإرسال…">إرسال لكامبين</Submit>
    </form>
  );
}
