"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { SafeResult } from "@/lib/fawry/codes";
import "./fawry.css";

export type SetSafe = (value: number | null) => Promise<SafeResult>;

const SAID: Record<SafeResult, string> = {
  ok: "اتحفظ.",
  amount: "اكتب رقم أكبر من صفر، أو سيبه فاضي.",
  failed: "ما اتحفظش. جرّب تاني بعد شوية.",
};

/** The balance the team counts as safe for this account; empty turns the warning off. */
export function SafeBalance({ safe, save }: { safe: number | null; save: SetSafe }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [said, setSaid] = useState<SafeResult | null>(null);
  return (
    <form
      className="fw-safe"
      onSubmit={(e) => {
        e.preventDefault();
        const text = String(new FormData(e.currentTarget).get("safe") ?? "").trim();
        setSaid(null);
        start(async () => {
          setSaid(await save(text === "" ? null : Number(text)).catch((): SafeResult => "failed"));
          router.refresh();
        });
      }}
    >
      <label className="fw-field">
        <span>الرقم الآمن للرصيد (ج.م)</span>
        <input key={safe} name="safe" type="number" min="1" step="any" inputMode="decimal" defaultValue={safe ?? ""} className="num" aria-describedby="fw-safe-note" />
      </label>
      <button type="submit" className="fw-btn" disabled={busy}>
        {busy ? "بيتحفظ…" : "احفظ"}
      </button>
      <p id="fw-safe-note" className="p-meta">
        لو الرصيد قل عنه، بيبقى أحمر عند العميل ويوصله تحذير على سلاك. سيبه فاضي لو مش عايز تنبيه.
      </p>
      {said ? (
        <p role="status" className={said === "ok" ? "p-notice p-notice-ok" : "p-notice p-notice-err"}>
          {SAID[said]}
        </p>
      ) : null}
    </form>
  );
}
