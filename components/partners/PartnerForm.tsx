"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { submitPartner, type ContactState } from "@/app/actions";
import { PROGRAM_TRACKS } from "@/lib/partners";

type Key = "name" | "company" | "service" | "track" | "phone";

/** The questions, asked one at a time. `{name}` / `{company}` fill from earlier answers. */
const STEPS: { key: Key; label: string; q: string; ph?: string; type?: "text" | "tel" }[] = [
  { key: "name", label: "الاسم", q: "مرحبًا، ما اسمك؟", ph: "اكتب اسمك" },
  { key: "company", label: "الشركة", q: "تشرّفنا يا {name}. ما اسم شركتك؟", ph: "اسم الشركة، أو اسمك إن كنت تعمل مستقلًا" },
  {
    key: "service",
    label: "مجال الخدمة",
    q: "ما الخدمة التي تقدّمها {company} للتجّار؟",
    ph: "مثال: أنظمة ERP، تطبيقات موبايل، توظيف…",
  },
  { key: "track", label: "نوع الشراكة", q: "أي نوع شراكة يناسبك؟" },
  { key: "phone", label: "التواصل", q: "أخيرًا، على أي رقم نتواصل معك؟", ph: "رقم الجوال / واتساب", type: "tel" },
];

const Arrow = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);

function SendButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary" style={{ height: 54, padding: "0 28px", gap: 10, fontSize: 16, opacity: pending ? 0.7 : 1 }}>
      {pending ? "جارٍ الإرسال…" : "إرسال الطلب"}
      {!pending && <Arrow />}
    </button>
  );
}

export function PartnerForm() {
  const [state, formAction] = useActionState<ContactState, FormData>(submitPartner, { ok: false });
  const [step, setStep] = useState(0);
  const [vals, setVals] = useState<Record<Key, string>>({ name: "", company: "", service: "", track: "", phone: "" });
  const [err, setErr] = useState(false);
  const first = useRef(true);
  const inputs = useRef<Partial<Record<Key, HTMLInputElement | null>>>({});

  // Focus the new question's field, but not on page load.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    inputs.current[STEPS[step].key]?.focus({ preventScroll: true });
  }, [step]);

  const set = (k: Key, v: string) => {
    setVals((s) => ({ ...s, [k]: v }));
    setErr(false);
  };

  const next = () => {
    const k = STEPS[step].key;
    // The service question is optional; the others need an answer.
    if (k !== "service" && !vals[k].trim()) {
      setErr(true);
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const fill = (q: string) => q.replace(/\{(\w+)\}/g, (_, k: Key) => vals[k] || "");

  const head = (
    <div>
      <div className="p-kick">طلب الانضمام</div>
      <h2 style={{ fontSize: "clamp(26px, 3vw, 32px)", fontWeight: 700, marginTop: 8 }}>كن شريكًا لكامبين</h2>
    </div>
  );

  if (state.ok) {
    return (
      <div className="p-apply">
      {head}
      <div className="p-q" style={{ justifyItems: "start" }}>
        <span style={{ width: 64, height: 64, borderRadius: "50%", background: "#32AC63", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <h3>وصلنا طلبك يا {vals.name}!</h3>
        <p style={{ fontSize: 18, color: "var(--fg2)" }}>سنراجع الطلب ونتواصل معك قريبًا.</p>
        {vals.track === "buyer" ? (
          <p style={{ color: "var(--fg2)" }}>
            ولتضيف عملاءك وتتابع عمولتك،{" "}
            <Link href="/signup" className="p-link">
              أنشئ حسابك
            </Link>{" "}
            واختر «ميديا باير».
          </p>
        ) : null}
      </div>
      </div>
    );
  }

  return (
    <div className="p-apply">
      <div style={{ display: "grid", gap: 22, alignContent: "start" }}>
        {head}
        <ol className="p-prog" aria-label="خطوات الطلب">
          {STEPS.map((s, i) => (
            <li key={s.key} className={i < step ? "done" : i === step ? "on" : ""} aria-current={i === step ? "step" : undefined}>
              <b className="num">{i + 1}</b>
              <span>{s.label}</span>
            </li>
          ))}
        </ol>
      </div>

      <form
        action={formAction}
        style={{ display: "grid" }}
        onKeyDown={(e) => {
          // Enter moves to the next question; it only sends on the last one.
          if (e.key === "Enter" && step < STEPS.length - 1) {
            e.preventDefault();
            next();
          }
        }}
      >
        {STEPS.map((s, i) => (
          <div key={s.key} className="p-q" hidden={i !== step}>
            <span className="p-hint num" style={{ display: "block" }}>
              {i + 1} / {STEPS.length}
            </span>
            <h3>
              <label htmlFor={s.key === "track" ? undefined : `pf-${s.key}`}>{fill(s.q)}</label>
            </h3>

            {s.key === "track" ? (
              <div className="p-opts" role="radiogroup">
                {PROGRAM_TRACKS.map((t) => (
                  <label key={t.value} className="p-opt">
                    <input
                      type="radio"
                      name="track"
                      value={t.value}
                      checked={vals.track === t.value}
                      ref={(el) => {
                        if (t.value === "referral") inputs.current.track = el;
                      }}
                      onChange={() => {
                        set("track", t.value);
                        setTimeout(() => setStep(i + 1), 250);
                      }}
                    />
                    <b style={{ fontSize: 21 }}>{t.label}</b>
                    <span style={{ color: "var(--fg2)", lineHeight: 1.7, fontSize: 15 }}>{t.text}</span>
                  </label>
                ))}
              </div>
            ) : (
              <input
                id={`pf-${s.key}`}
                ref={(el) => {
                  inputs.current[s.key] = el;
                }}
                name={s.key}
                type={s.type ?? "text"}
                placeholder={s.ph}
                autoComplete={s.key === "name" ? "name" : s.key === "company" ? "organization" : s.key === "phone" ? "tel" : "off"}
                value={vals[s.key]}
                onChange={(e) => set(s.key, e.target.value)}
                className={err && i === step ? "err" : undefined}
                aria-invalid={err && i === step}
              />
            )}

            {err && i === step && (
              <p role="alert" style={{ margin: 0, fontSize: 14, color: "var(--accent)", fontWeight: 600 }}>
                {s.key === "track" ? "اختر نوع الشراكة." : "من فضلك أكمل هذه الخانة."}
              </p>
            )}
            {state.error && i === STEPS.length - 1 && (
              <p role="alert" style={{ margin: 0, fontSize: 14, color: "var(--accent)", fontWeight: 600 }}>
                {state.error}
              </p>
            )}

            <div className="p-row">
              {s.key === "track" ? null : i === STEPS.length - 1 ? (
                <SendButton />
              ) : (
                <button type="button" onClick={next} className="btn-primary" style={{ height: 54, padding: "0 28px", gap: 10, fontSize: 16 }}>
                  التالي <Arrow />
                </button>
              )}
              {i > 0 && (
                <button type="button" className="p-back" onClick={() => setStep(i - 1)}>
                  → رجوع
                </button>
              )}
              {s.key !== "track" && <span className="p-hint">أو اضغط Enter ↵</span>}
            </div>
          </div>
        ))}

        {/* honeypot */}
        <input
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
        />
      </form>
    </div>
  );
}
