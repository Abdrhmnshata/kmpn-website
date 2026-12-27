"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Empty, Status } from "@/components/portal/Bits";
import { PLATFORMS, plain, type AddResult, type Code, type CodeState, type NewCode, type WriteResult } from "@/lib/fawry/codes";
import type { Codes } from "@/lib/fawry/data";
import { Copy, Pickers, TONE, longDay, momentOf, nf, useFresh } from "./parts";
import "@/components/creative/creative.css";
import "./fawry.css";

/**
 * The team's Fawry codes: add one, and see it turn paid when the client pays
 * it. The client's side is ./ClientCodes.tsx.
 */

export type FawryActions = {
  add: (code: NewCode) => Promise<AddResult>;
  status: (id: number, to: CodeState) => Promise<WriteResult>;
  remove: (id: number) => Promise<WriteResult>;
};

const LABEL: Record<CodeState, string> = { Pending: "لسه ما اتدفعش", Paid: "تم الدفع", Expired: "منتهي" };

const WROTE: Record<Exclude<WriteResult, "ok">, string> = {
  changed: "ما اتسجلش: حالة الكود اتغيرت من ناحية تانية. القايمة اتحدّثت، بص عليها وجرّب تاني.",
  gone: "الكود ده اتحذف.",
  failed: "ما اتسجلش. جرّب تاني بعد شوية.",
};
const ADDED: Record<Exclude<AddResult, "ok">, string> = {
  taken: "الكود ده متضاف قبل كده.",
  code: "رقم الكود مش مظبوط: أرقام أو حروف إنجليزي بس، من 4 لـ 30.",
  amount: "المبلغ لازم يكون رقم أكبر من صفر.",
  day: "اختار يوم الدفع.",
  failed: "الكود ما اتضافش. جرّب تاني بعد شوية.",
};

type Note = { ok: boolean; text: string } | null;
const Said = ({ note }: { note: Note }) =>
  note ? (
    <p role="status" className={note.ok ? "p-notice p-notice-ok" : "p-notice p-notice-err"}>
      {note.text}
    </p>
  ) : null;

export function FawryBoard({ data, here, actions }: { data: Codes; here: string; actions: FawryActions }) {
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [added, setAdded] = useState<Note>(null);
  const [note, setNote] = useState<Note>(null);
  const [sure, setSure] = useState<number | null>(null);
  const [state, setState] = useState("");
  const form = useRef<HTMLFormElement>(null);
  useFresh(data.at);
  const wait = busy !== null || refreshing;
  const update = () => refresh(() => router.refresh());

  async function add(f: FormData) {
    setBusy("add");
    setAdded(null);
    const code = plain(String(f.get("code") ?? ""));
    const result = await actions
      .add({ code, amount: Number(f.get("amount")), day: String(f.get("day") ?? ""), platform: String(f.get("platform") ?? "") })
      .catch((): AddResult => "failed");
    setAdded(result === "ok" ? { ok: true, text: `الكود ${code} اتضاف، ومستني العميل يدفعه.` } : { ok: false, text: ADDED[result] });
    if (result === "ok") form.current?.reset();
    setBusy(null);
    update();
  }

  async function write(c: Code, run: () => Promise<WriteResult>, said: string) {
    setBusy(`c${c.id}`);
    setNote(null);
    setSure(null);
    const result = await run().catch((): WriteResult => "failed");
    setNote(result === "ok" ? { ok: true, text: said } : { ok: false, text: WROTE[result] });
    setBusy(null);
    update();
  }

  if (data.problem) {
    return (
      <div className="cx fw">
        {data.problem === "setup" ? (
          <div className="p-banner">
            <strong>فاضل خطوة تجهيز.</strong> شغّل ملف <code dir="ltr">0008_fawry_codes.sql</code> في Supabase مرة واحدة.
          </div>
        ) : (
          <p role="alert" className="p-notice p-notice-err">
            الأكواد مش ظاهرة دلوقتي. حدّث الصفحة بعد دقيقة.
          </p>
        )}
      </div>
    );
  }

  const total = data.waiting.reduce((n, c) => n + c.amount, 0);
  const codes = data.codes.filter((c) => !state || c.status === state);

  return (
    <div className="cx fw">
      <section className="card fw-add" aria-labelledby="fw-add">
        <h2 id="fw-add">ضيف كود</h2>
        <form
          ref={form}
          onSubmit={(e) => {
            e.preventDefault();
            void add(new FormData(e.currentTarget));
          }}
        >
          <label className="fw-field">
            <span>رقم الكود</span>
            <input name="code" required autoComplete="off" inputMode="numeric" dir="ltr" className="num" />
          </label>
          <label className="fw-field">
            <span>المبلغ (ج.م)</span>
            <input name="amount" required type="number" min="1" step="any" inputMode="decimal" className="num" />
          </label>
          <label className="fw-field">
            <span>يتدفع يوم</span>
            <input key={data.today} name="day" required type="date" defaultValue={data.today} />
          </label>
          <label className="fw-field">
            <span>المنصة</span>
            <select name="platform" defaultValue={PLATFORMS[0]}>
              {PLATFORMS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn-primary" disabled={wait}>
            {busy === "add" ? "بيتضاف…" : "ضيف الكود"}
          </button>
        </form>
        <Said note={added} />
      </section>

      <section className="cx-block" aria-labelledby="fw-due">
        <div className="cx-block-head">
          <h2 id="fw-due">
            لسه ما اتدفعش <span className="p-count num">{data.waiting.length}</span>
          </h2>
          {data.waiting.length ? (
            <span className="p-meta">
              الإجمالي <b className="num">{nf(total)}</b> ج.م
            </span>
          ) : null}
        </div>
        <Said note={note} />
        {data.waiting.length ? (
          <ul className="fw-rows">
            {data.waiting.map((c) => (
              <li key={c.id}>
                <div className="fw-row-what">
                  <b className="num fw-row-code" dir="ltr">
                    {c.code}
                  </b>
                  <span>
                    <b className="num">{nf(c.amount)}</b> ج.م
                  </span>
                  <span className="p-meta">{c.platform}</span>
                  {c.day < data.today ? <Status label={`متأخر من ${longDay(c.day)}`} tone="bad" /> : <span className="p-meta">{c.day === data.today ? "النهارده" : longDay(c.day)}</span>}
                </div>
                <div className="fw-row-do">
                  <Copy code={c.code} say="انسخ" done="اتنسخ" failed="انسخه بإيدك" />
                  <button type="button" className="fw-btn" disabled={wait} onClick={() => void write(c, () => actions.status(c.id, "Paid"), `الكود ${c.code} اتسجل إنه اتدفع.`)}>
                    {busy === `c${c.id}` ? "بيتسجّل…" : "تم الدفع"}
                  </button>
                  <button type="button" className="fw-btn" disabled={wait} onClick={() => void write(c, () => actions.status(c.id, "Expired"), `الكود ${c.code} بقى منتهي، ومش مطلوب من العميل.`)}>
                    منتهي
                  </button>
                  {sure === c.id ? (
                    <button type="button" className="fw-btn is-bad" disabled={wait} onClick={() => void write(c, () => actions.remove(c.id), `الكود ${c.code} اتحذف.`)}>
                      أكّد الحذف
                    </button>
                  ) : (
                    <button type="button" className="fw-btn" disabled={wait} onClick={() => setSure(c.id)}>
                      احذف
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>مفيش أكواد مستنية الدفع.</Empty>
        )}
      </section>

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
                  <th scope="col">المنصة</th>
                  <th scope="col">الحالة</th>
                  <th scope="col">مين علّم عليه</th>
                  <th scope="col" aria-label="تعديل" />
                </tr>
              </thead>
              <tbody>
                {codes.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">{longDay(c.day)}</th>
                    <td className="num">{c.code || "—"}</td>
                    <td className="num">{nf(c.amount)}</td>
                    <td>{c.platform}</td>
                    <td>
                      <Status label={LABEL[c.status]} tone={TONE[c.status]} />
                    </td>
                    <td>
                      {c.paidName || "—"}
                      {c.paidAt ? <span className="fw-cap">{momentOf(c.paidAt)}</span> : null}
                    </td>
                    <td>
                      {c.status === "Pending" ? null : (
                        <button type="button" className="fw-btn" disabled={wait} onClick={() => void write(c, () => actions.status(c.id, "Pending"), `الكود ${c.code} رجع مستني الدفع.`)}>
                          رجّعه للانتظار
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>مفيش أكواد هنا.</Empty>
        )}
      </section>
    </div>
  );
}
