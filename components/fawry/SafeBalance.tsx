"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import type { SafeResult } from "@/lib/fawry/codes";
import { momentOf } from "./parts";
import "./fawry.css";

/** Saves an amount, or null for none. */
export type SetAmount = (value: number | null) => Promise<SafeResult>;

const FAILED = "ما اتحفظش. جرّب تاني بعد شوية.";

function AmountForm({ label, note, value, min, wrong, empty, save }: { label: string; note: string; value: number | null; min: number; wrong: string; /** Whether it may be left empty. */ empty: boolean; save: SetAmount }) {
  const router = useRouter();
  const id = useId();
  const [busy, start] = useTransition();
  const [said, setSaid] = useState<SafeResult | null>(null);
  return (
    <form
      className="fw-safe"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const text = String(new FormData(form).get("amount") ?? "").trim();
        setSaid(null);
        start(async () => {
          const result = await save(text === "" ? null : Number(text)).catch((): SafeResult => "failed");
          setSaid(result);
          if (result === "ok" && !empty) form.reset();
          router.refresh();
        });
      }}
    >
      <label className="fw-field">
        <span>{label}</span>
        <input key={value} name="amount" type="number" min={min} step="any" required={!empty} inputMode="decimal" defaultValue={value ?? ""} className="num" aria-describedby={id} />
      </label>
      <button type="submit" className="fw-btn" disabled={busy}>
        {busy ? "بيتحفظ…" : "احفظ"}
      </button>
      <p id={id} className="p-meta">
        {note}
      </p>
      {said ? (
        <p role="status" className={said === "ok" ? "p-notice p-notice-ok" : "p-notice p-notice-err"}>
          {said === "ok" ? "اتحفظ." : said === "amount" ? wrong : FAILED}
        </p>
      ) : null}
    </form>
  );
}

/** The balance the team counts as safe for this account; empty turns the warning off. */
export function SafeBalance({ safe, save }: { safe: number | null; save: SetAmount }) {
  return (
    <AmountForm
      label="الرقم الآمن للرصيد (ج.م)"
      note="لو الرصيد قل عنه، بيبقى أحمر عند العميل ويوصله تحذير على سلاك. سيبه فاضي لو مش عايز تنبيه."
      value={safe}
      min={1}
      wrong="اكتب رقم أكبر من صفر، أو سيبه فاضي."
      empty
      save={save}
    />
  );
}

/** The balance as it is on Meta now, to count from while Meta does not tell it. `at` is when it was last written. */
export function CountedBalance({ at, save }: { at: string | null; save: SetAmount }) {
  return (
    <AmountForm
      label="الرصيد على ميتا دلوقتي (ج.م)"
      note={`اكتب رقم «Funds» زي ما هو في صفحة الفوترة في Ads Manager، من غير ما تطرح المستحق. البورتال هيزوّد عليه كل شحنة توصل ميتا بعد كده ويطرح كل خصم.${at ? ` آخر مرة اتكتب: ${momentOf(at)}. جدّده لو لقيته مختلف عن ميتا.` : ""}`}
      value={null}
      min={0}
      wrong="اكتب الرصيد بالأرقام."
      empty={false}
      save={save}
    />
  );
}
