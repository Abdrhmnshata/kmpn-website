"use client";

import { useActionState, useState } from "react";
import type { AdminState } from "@/app/admin/actions";
import {
  addPartnerEmail,
  removePartnerEmail,
  savePartnerDeal,
  savePartnerOpening,
  savePartnerStage,
} from "@/app/admin/partner-actions";
import { Field, Notice, Submit } from "@/components/portal/FormBits";
import { DUE_DAYS, PACKAGES, type Package, type Rates } from "@/lib/partners/buyers";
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

/** `choose`: a media buyer's sections are always the same, so they are not asked about. */
export function PartnerOpening({ slug, active, sections, choose = true }: { slug: string; active: boolean; sections: Section[]; choose?: boolean }) {
  const [state, action] = useActionState<AdminState, FormData>(savePartnerOpening.bind(null, slug), {});
  return (
    <form action={action} className="a-sections" key={`${active}${sections.join()}`}>
      <div className="a-checks">
        <label className="a-check">
          <input type="checkbox" name="active" value="1" defaultChecked={active} />
          <span>البوابة مفتوحة</span>
        </label>
        {SECTIONS.filter((s) => choose && s !== "overview").map((s) => (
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

/** Where the deal got to: Pipedrive says it for a linked one. */
const DealStage = ({ deal, fallback }: { deal?: Deal; fallback: Stage }) =>
  deal?.linked ? (
    <div className="p-label">
      <span>الحالة (بتتغيّر من Pipedrive)</span>
      <input type="hidden" name="stage" value={deal.stage} />
      <strong>{STAGE_LABEL[deal.stage]}</strong>
    </div>
  ) : (
    pick("الحالة", "stage", deal?.stage ?? fallback, STAGES.map((s) => [s, STAGE_LABEL[s]]))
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
        <DealStage deal={deal} fallback="Client Contacted" />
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

const Tick = ({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) => (
  <label className="a-check">
    <input type="checkbox" name={name} value="1" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    <span>{children}</span>
  </label>
);

/**
 * One client a media buyer sent, with the commission on it; without `deal`, a
 * new one. The rate comes with the package and can be changed. That it is due
 * follows from the dates; only «اتدفعت» is the director's word.
 */
export function BuyerDeal({ slug, deal, rates }: { slug: string; deal?: Deal; rates: Rates }) {
  const [state, action] = useActionState<AdminState, FormData>(savePartnerDeal.bind(null, slug, deal?.id ?? ""), {});
  const [rate, setRate] = useState(String(deal?.rate ?? ""));
  const [installments, setInstallments] = useState(deal?.terms?.installments ?? false);
  const [paid, setPaid] = useState(deal?.payment === "Paid");
  return (
    <form action={action} className="p-form">
      <div className="a-deal">
        <Field label="العميل" name="client" defaultValue={deal?.client} maxLength={200} required />
        <Field label="المتجر" name="store" dir="ltr" defaultValue={deal?.store ?? ""} maxLength={500} />
        <Field label="محتاج إيه" name="service" defaultValue={deal?.service} maxLength={300} />
        <DealStage deal={deal} fallback="Under Review" />
        <label className="p-label">
          <span>الباقة</span>
          <select
            name="package"
            className="field"
            defaultValue={deal?.terms?.package ?? ""}
            onChange={(e) => setRate(String(rates[e.target.value as Package] ?? ""))}
          >
            <option value="">لسه</option>
            {PACKAGES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <Field label="سعر الباقة من غير الإضافات" name="value" inputMode="decimal" dir="ltr" defaultValue={deal?.value ?? ""} />
        {pick("العملة", "currency", deal?.currency ?? "EGP", CURRENCIES.map((c) => [c, c]))}
        <Field label="نسبة العمولة %" name="rate" inputMode="decimal" dir="ltr" value={rate} onChange={(e) => setRate(e.target.value)} />
        <Field label="يوم إطلاق المتجر" name="launch" type="date" defaultValue={deal?.terms?.launch ?? ""} />
        {installments ? <Field label="يوم دفع آخر قسط" name="lastPaid" type="date" defaultValue={deal?.terms?.lastPaid ?? ""} /> : null}
      </div>
      <div className="a-checks">
        <Tick name="installments" checked={installments} onChange={setInstallments}>
          العميل بيقسّط
        </Tick>
        <Tick name="paid" checked={paid} onChange={setPaid}>
          العمولة اتدفعت
        </Tick>
      </div>
      <input type="hidden" name="payment" value={paid ? "Paid" : "Not due yet"} />
      <p className="p-meta">
        {installments ? "العمولة بتُستحق يوم ما العميل يدفع آخر قسط. اكتب اليوم لما يدفعه." : `العمولة بتُستحق بعد ${DUE_DAYS} يوم من إطلاق المتجر.`}
      </p>
      <div className="a-inline">
        <Submit pending="…">{deal ? "احفظ" : "ضيف الفرصة"}</Submit>
        <Result state={state} />
      </div>
    </form>
  );
}
