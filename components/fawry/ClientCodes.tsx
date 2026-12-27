"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Empty, Status } from "@/components/portal/Bits";
import { UNDO_MINUTES, type Code, type CodeState, type WriteResult } from "@/lib/fawry/codes";
import type { Codes } from "@/lib/fawry/data";
import { Copy, Pickers, TONE, longDay, nf, shortDay, useFresh } from "./parts";
import "@/components/creative/creative.css";
import "./fawry.css";

/**
 * A client's Fawry codes: the ones to pay first, each with its number to copy
 * and «تم الدفع» once it is paid, which KMPN's team sees at once
 * (./FawryBoard.tsx). Under them, every code of a month.
 */

export type SetStatus = (id: number, to: "Paid" | "Pending") => Promise<WriteResult>;

const LABEL: Record<CodeState, string> = { Pending: "لم يُدفع بعد", Paid: "تم الدفع", Expired: "منتهي" };

const WROTE: Record<Exclude<WriteResult, "ok">, string> = {
  changed: "تغيّرت حالة هذا الكود قبل قليل. حدّثنا القائمة، راجعها ثم جرّب مرة أخرى.",
  gone: "ألغى فريق كامبين هذا الكود. إن كنت قد دفعته فتواصل معنا.",
  failed: "لم تُسجَّل الحالة. جرّب مرة أخرى بعد قليل.",
};

export function ClientCodes({
  data,
  here,
  setStatus,
}: {
  data: Codes;
  /** This page's address, for the month picker; it may have a query of its own. */
  here: string;
  /** Without it the page only reads: the director looking at it as the client. */
  setStatus?: SetStatus;
}) {
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [busy, setBusy] = useState<number | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [state, setState] = useState("");
  const { waiting, mine, today } = data;
  useFresh(data.at);

  async function mark(c: Code, to: "Paid" | "Pending") {
    if (!setStatus) return;
    setBusy(c.id);
    setNote(null);
    const result = await setStatus(c.id, to).catch((): WriteResult => "failed");
    setNote(
      result !== "ok"
        ? { ok: false, text: WROTE[result] }
        : { ok: true, text: to === "Paid" ? `سجّلنا دفع الكود ${c.code}. شكرًا لك.` : `أعدنا الكود ${c.code} إلى انتظار الدفع.` },
    );
    setBusy(null);
    refresh(() => router.refresh());
  }

  const total = waiting.reduce((n, c) => n + c.amount, 0);
  const codes = data.codes.filter((c) => !state || c.status === state);
  const wait = busy !== null || refreshing || !setStatus;

  return (
    <div className="cx fw">
      {data.problem ? (
        <p role="alert" className="p-notice p-notice-err">
          لم نتمكن من عرض الأكواد الآن. حدّث الصفحة بعد دقيقة.
        </p>
      ) : (
        <section className="cx-block" aria-labelledby="fw-due">
          <div className="cx-block-head">
            <h2 id="fw-due">
              أكواد لم تُدفع بعد <span className="p-count num">{waiting.length}</span>
            </h2>
            {waiting.length ? (
              <span className="p-meta">
                الإجمالي <b className="num">{nf(total)}</b> ج.م
              </span>
            ) : null}
          </div>
          {note ? (
            <p role="status" className={note.ok ? "p-notice p-notice-ok" : "p-notice p-notice-err"}>
              {note.text}
            </p>
          ) : null}
          {waiting.length ? (
            <ul className="fw-due">
              {waiting.map((c) => (
                <li key={c.id} className="card fw-card">
                  <div className="fw-card-head">
                    <strong>
                      <span className="num">{nf(c.amount)}</span> <small>ج.م</small>
                    </strong>
                    {c.day < today ? (
                      <Status label={`متأخر منذ ${longDay(c.day)}`} tone="bad" />
                    ) : c.day === today ? (
                      <Status label="مطلوب اليوم" tone="warn" />
                    ) : (
                      <span className="p-meta">مطلوب {longDay(c.day)}</span>
                    )}
                  </div>
                  <span className="fw-number num" dir="ltr">
                    {c.code}
                  </span>
                  <div className="fw-card-do">
                    <Copy code={c.code} say="نسخ الكود" done="تم النسخ ✓" failed="انسخه يدويًا" className="btn-primary fw-copy" />
                    <button type="button" className="fw-btn fw-paid" disabled={wait} onClick={() => void mark(c, "Paid")}>
                      {busy === c.id ? "جارٍ التسجيل…" : "تم الدفع"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>لا توجد أكواد تنتظر الدفع الآن. عندما يضيف فريق كامبين كودًا جديدًا سيظهر هنا.</Empty>
          )}
          {mine.length ? (
            <div className="fw-just">
              <h3>سجّلت دفعها للتو</h3>
              <ul className="fw-codes">
                {mine.map((c) => (
                  <li key={c.id}>
                    <span className="num" dir="ltr">
                      {c.code}
                    </span>
                    <span>
                      <b className="num">{nf(c.amount)}</b> ج.م
                    </span>
                    <Status label={LABEL.Paid} tone="ok" />
                    <button type="button" className="fw-btn" disabled={wait} onClick={() => void mark(c, "Pending")}>
                      {busy === c.id ? "جارٍ التسجيل…" : "تراجع"}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="p-meta">يمكنك التراجع خلال {UNDO_MINUTES} دقيقة. بعدها تواصل مع فريق كامبين.</p>
            </div>
          ) : null}
        </section>
      )}

      {data.problem ? null : (
        <section className="cx-block" aria-labelledby="fw-codes">
          <div className="cx-block-head">
            <h2 id="fw-codes">كل الأكواد</h2>
            <Pickers month={data.month} months={data.months} here={here} state={state} setState={setState} labels={LABEL} />
          </div>
          {codes.length ? (
            <div className="cx-scroll fw-list">
              <table className="cx-table">
                <thead>
                  <tr>
                    <th scope="col">التاريخ</th>
                    <th scope="col">الكود</th>
                    <th scope="col">المبلغ</th>
                    <th scope="col">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {codes.map((c) => (
                    <tr key={c.id}>
                      <th scope="row">{shortDay(c.day)}</th>
                      <td className="num">{c.code || "—"}</td>
                      <td className="num">{nf(c.amount)}</td>
                      <td>
                        <Status label={LABEL[c.status]} tone={TONE[c.status]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>لا توجد أكواد هنا.</Empty>
          )}
        </section>
      )}
    </div>
  );
}
