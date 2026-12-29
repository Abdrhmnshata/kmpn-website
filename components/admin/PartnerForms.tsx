"use client";

import { useActionState } from "react";
import type { AdminState } from "@/app/admin/actions";
import {
  addPartnerEmail,
  removePartnerEmail,
  savePartnerDeal,
  savePartnerOpening,
  savePartnerStage,
} from "@/app/admin/partner-actions";
import { Field, Notice, Submit } from "@/components/portal/FormBits";
import { PAYMENT_LABEL, SECTION_LABEL, STAGE_LABEL } from "@/lib/partners/labels";
import { CURRENCIES, PAYMENTS, SECTIONS, STAGES, type Deal, type Section, type Stage } from "@/lib/partners/types";

/** The director's forms on a partner's page; each writes to Notion. */

const Result = ({ state }: { state: AdminState }) => <Notice error={state.error} message={state.ok ? state.message : undefined} />;

export function PartnerEmails({ slug, emails }: { slug: string; emails: string[] }) {
  const [added, add] = useActionState<AdminState, FormData>(addPartnerEmail.bind(null, slug), {});
  const [removed, remove] = useActionState<AdminState, FormData>(removePartnerEmail.bind(null, slug), {});
  return (
    <>
      <div className="a-chips">
        {emails.length ? (
          emails.map((email) => (
            <form key={email} action={remove} className="a-chip">
              <input type="hidden" name="email" value={email} />
              <span dir="ltr">{email}</span>
              <button type="submit" className="a-chip-x" aria-label={`شيل ${email}`} title="شيل الإيميل">
                ×
              </button>
            </form>
          ))
        ) : (
          <span className="p-meta">مفيش إيميلات لسه.</span>
        )}
      </div>
      {removed.error ? <Result state={removed} /> : null}
      <form action={add} className="a-inline">
        <input type="email" name="email" className="field a-email" placeholder="name@company.com" required dir="ltr" aria-label="إيميل جديد" />
        <Submit pending="…" variant="outline">
          ضيف
        </Submit>
        <Result state={added} />
      </form>
    </>
  );
}

export function PartnerOpening({ slug, active, sections }: { slug: string; active: boolean; sections: Section[] }) {
  const [state, action] = useActionState<AdminState, FormData>(savePartnerOpening.bind(null, slug), {});
  return (
    <form action={action} className="a-sections" key={`${active}${sections.join()}`}>
      <div className="a-checks">
        <label className="a-check">
          <input type="checkbox" name="active" value="1" defaultChecked={active} />
          <span>البوابة مفتوحة</span>
        </label>
        {SECTIONS.filter((s) => s !== "overview").map((s) => (
          <label key={s} className="a-check">
            <input type="checkbox" name="section" value={s} defaultChecked={sections.includes(s)} />
            <span>{SECTION_LABEL[s]}</span>
          </label>
        ))}
      </div>
      <div className="a-inline">
        <Submit pending="…">احفظ</Submit>
        <Result state={state} />
      </div>
    </form>
  );
}

const Stages = ({ value }: { value: Stage }) => (
  <select name="stage" className="field a-select" defaultValue={value} aria-label="الحالة">
    {STAGES.map((s) => (
      <option key={s} value={s}>
        {STAGE_LABEL[s]}
      </option>
    ))}
  </select>
);

export function PartnerStage({ slug, clientId, stage }: { slug: string; clientId: string; stage: Stage }) {
  const [state, action] = useActionState<AdminState, FormData>(savePartnerStage.bind(null, slug, clientId), {});
  return (
    <form action={action} className="a-inline" key={stage}>
      <Stages value={stage} />
      <Submit pending="…" variant="outline">
        احفظ
      </Submit>
      <Result state={state} />
    </form>
  );
}

const pick = (label: string, name: string, value: string, options: [string, string][]) => (
  <label className="p-label">
    <span>{label}</span>
    <select name={name} className="field" defaultValue={value}>
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  </label>
);

/** One referral with its commission; without `deal`, a new one. `clients`: names to choose from. */
export function PartnerDeal({ slug, partner, deal, clients = [] }: { slug: string; partner: string; deal?: Deal; clients?: string[] }) {
  const [state, action] = useActionState<AdminState, FormData>(savePartnerDeal.bind(null, slug, deal?.id ?? ""), {});
  return (
    <form action={action} className="p-form" key={JSON.stringify(deal)}>
      <div className="a-deal">
        <Field label="العميل" name="client" list={deal ? undefined : "partner-clients"} defaultValue={deal?.client} maxLength={200} required />
        {deal
          ? null
          : pick("مين رشّحه؟", "from", "kmpn", [
              ["kmpn", "كامبين"],
              ["partner", partner],
            ])}
        <Field label="الموقع" name="store" dir="ltr" defaultValue={deal?.store ?? ""} maxLength={500} />
        <Field label="الخدمة" name="service" defaultValue={deal?.service} maxLength={300} />
        {deal?.linked ? (
          <div className="p-label">
            <span>الحالة (بتتغيّر من Pipedrive)</span>
            <input type="hidden" name="stage" value={deal.stage} />
            <strong>{STAGE_LABEL[deal.stage]}</strong>
          </div>
        ) : (
          pick("الحالة", "stage", deal?.stage ?? "Client Contacted", STAGES.map((s) => [s, STAGE_LABEL[s]]))
        )}
        <Field label="قيمة الاتفاق" name="value" inputMode="decimal" dir="ltr" defaultValue={deal?.value ?? ""} />
        {pick("العملة", "currency", deal?.currency ?? "EGP", CURRENCIES.map((c) => [c, c]))}
        <Field label="نسبة العمولة %" name="rate" inputMode="decimal" dir="ltr" defaultValue={deal?.rate ?? ""} />
        {pick("دفع العمولة", "payment", deal?.payment ?? "Not due yet", PAYMENTS.map((p) => [p, PAYMENT_LABEL[p]]))}
      </div>
      {deal ? null : (
        <datalist id="partner-clients">
          {clients.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      )}
      <div className="a-inline">
        <Submit pending="…">{deal ? "احفظ" : "ضيف الترشيح"}</Submit>
        <Result state={state} />
      </div>
    </form>
  );
}
