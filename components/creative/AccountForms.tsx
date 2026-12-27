"use client";

import { useActionState, useState } from "react";
import type { MetaAccount } from "@/lib/creative/meta";

export type FormState = { ok?: boolean; error?: string; message?: string };
type FormAction = (state: FormState, form: FormData) => Promise<FormState>;

function Said({ state }: { state: FormState }) {
  const text = state.error ?? state.message;
  return text ? (
    <p role={state.error ? "alert" : "status"} className={state.error ? "p-notice p-notice-err" : "p-notice p-notice-ok"}>
      {text}
    </p>
  ) : null;
}

const Goals = ({ target, floor }: { target?: number | null; floor?: number | null }) => (
  <>
    <label>
      <span>العائد المستهدف (ROAS)</span>
      <input name="target" type="number" inputMode="decimal" min="0.1" max="100" step="0.1" defaultValue={target ?? ""} placeholder="6" dir="ltr" />
    </label>
    <label>
      <span>الحد الأدنى المقبول</span>
      <input name="floor" type="number" inputMode="decimal" min="0.1" max="100" step="0.1" defaultValue={floor ?? ""} placeholder="5" dir="ltr" />
    </label>
  </>
);

export type ClientChoice = { id: string; name: string };

const ClientOf = ({ clients, value }: { clients: ClientChoice[]; value?: string | null }) => (
  <label>
    <span>العميل في KC (عشان لو شاركت التقرير معاه)</span>
    <select name="customer" defaultValue={value ?? ""}>
      <option value="">مش مربوط بعميل</option>
      {clients.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  </label>
);

/** The director adds an ad account from those the Meta token can read. */
export function AddAccount({
  action,
  accounts,
  clients,
  since,
}: {
  action: FormAction;
  accounts: MetaAccount[];
  clients: ClientChoice[];
  since: string;
}) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run} className="card cx-form">
      <h2>ضيف حساب إعلاني</h2>
      <div className="cx-fields">
        <label>
          <span>الحساب على ميتا</span>
          <select name="meta" required defaultValue="">
            <option value="" disabled>
              اختار حساب
            </option>
            {accounts.map((a) => (
              <option key={a.metaId} value={a.metaId}>
                {a.name} · {a.currency}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>اسم العميل زي ما هيظهر</span>
          <input name="name" required maxLength={60} placeholder="Ottroja" />
        </label>
        <label>
          <span>الاسم في الرابط، بالإنجليزي</span>
          <input name="slug" required maxLength={40} pattern="[a-z0-9][a-z0-9\-]*" placeholder="ottroja" dir="ltr" />
        </label>
        <label>
          <span>هات الأرقام من يوم</span>
          <input name="since" type="date" required defaultValue={since} dir="ltr" />
        </label>
        <Goals />
        <ClientOf clients={clients} />
      </div>
      <Said state={state} />
      <button type="submit" className="btn-primary p-small-btn" disabled={pending}>
        {pending ? "بيتضاف…" : "ضيف الحساب"}
      </button>
    </form>
  );
}

/** The account's goals, which the verdicts are measured against, and the client it belongs to. */
export function EditGoals({
  action,
  target,
  floor,
  clients,
  customer,
}: {
  action: FormAction;
  target: number | null;
  floor: number | null;
  clients: ClientChoice[];
  customer: string | null;
}) {
  const [state, run, pending] = useActionState(action, {});
  const [open, setOpen] = useState(!target);
  return (
    <details className="cx-goals" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{target ? "إعدادات الحساب" : "حدّد الهدف"}</summary>
      <form action={run} className="card cx-form">
        <div className="cx-fields">
          <Goals target={target} floor={floor} />
          <ClientOf clients={clients} value={customer} />
        </div>
        <Said state={state} />
        <button type="submit" className="btn-primary p-small-btn" disabled={pending}>
          {pending ? "بيتحفظ…" : "احفظ"}
        </button>
      </form>
    </details>
  );
}
