"use client";

import { useActionState, useState } from "react";
import { answerRequest, sendLeave, withdrawLeave, type HrState } from "@/app/team/hr/actions";
import { Notice, Submit } from "@/components/portal/FormBits";
import { balanceOf } from "@/lib/hr/balance";
import { LEAVE_TYPE, daysLabel, shortDate } from "@/lib/hr/labels";
import { LEAVE_TYPES, eachDay, isWeekend, workingDays, type Holiday, type Leave, type LeaveType, type Person } from "@/lib/hr/types";

const LETTER = ["ح", "ن", "ت", "ر", "خ", "ج", "س"];
const ORDER: LeaveType[] = ["Annual", "Emergency", "Sick", "Remote", "Unpaid"];

/** Ask for a leave: the days and what is left are worked out while choosing. */
export function LeaveRequestForm({
  person,
  leaves,
  holidays,
  today,
  oldest,
  goesTo,
}: {
  /** The signed-in person and their own leaves only. */
  person: Person;
  leaves: Leave[];
  holidays: Holiday[];
  today: string;
  oldest: string;
  goesTo: string;
}) {
  const [state, action] = useActionState<HrState, FormData>(sendLeave, {});
  const [type, setType] = useState<LeaveType>("Annual");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [reason, setReason] = useState("");

  const days = eachDay(start, end);
  const named = new Map(holidays.map((h) => [h.day, h.name]));
  const count = workingDays(start, end, holidays);
  const inside = days.filter((d) => named.has(d));
  const b = balanceOf(person, leaves, start || today);
  const fromAnnual = type === "Annual" || type === "Emergency";
  const free = b.left === null ? null : b.left - b.pending;

  const problem = !fromAnnual || !count
    ? null
    : free === null
      ? `مفيش رصيد سنوي: ${b.why}.`
      : count > free
        ? `الأيام دي أكتر من المتاح ليك (${daysLabel(Math.max(0, free))}).`
        : type === "Emergency" && count > b.casualLeft
          ? `فاضلك من العارضة ${daysLabel(Math.max(0, b.casualLeft))} السنة دي.`
          : null;

  return (
    <form action={action} className="e-form">
      <fieldset className="e-types">
        <legend>نوع الإجازة</legend>
        {ORDER.filter((t) => LEAVE_TYPES.includes(t)).map((t) => (
          <label key={t} className="a-pill">
            <input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} />
            <span>{LEAVE_TYPE[t]}</span>
          </label>
        ))}
      </fieldset>

      <div className="e-dates">
        <label className="p-label">
          <span>من</span>
          <input
            name="start"
            type="date"
            className="field"
            required
            min={oldest}
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              if (end < e.target.value) setEnd(e.target.value);
            }}
          />
        </label>
        <label className="p-label">
          <span>لحد</span>
          <input name="end" type="date" className="field" required min={start} value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>

      <section className="card p-card" aria-live="polite">
        <div className="p-card-head">
          <h2 className="e-h2">{count ? `${daysLabel(count)} شغل` : "مفيش أيام شغل"}</h2>
          <span className="p-meta">الجمعة والسبت مش محسوبين</span>
        </div>
        {days.length <= 21 ? (
          <div className="e-strip" aria-hidden="true">
            {days.map((d) => (
              <span key={d} className={named.has(d) ? "e-chip e-chip-holiday" : isWeekend(d) ? "e-chip e-chip-off" : "e-chip"}>
                {LETTER[new Date(`${d}T00:00:00Z`).getUTCDay()]}
                <strong className="num">{Number(d.slice(8))}</strong>
              </span>
            ))}
          </div>
        ) : null}
        {inside.length ? (
          <p className="e-info">{inside.map((d) => `${shortDate(d)}: ${named.get(d)}`).join("، ")}. مش هتتخصم.</p>
        ) : null}
        {problem ? (
          <p className="e-problem">{problem}</p>
        ) : fromAnnual && free !== null && count ? (
          <p className="e-after">
            المتاح ليك {daysLabel(free)}، وهيبقى {free - count ? daysLabel(free - count) : "صفر"} بعد الموافقة.
          </p>
        ) : type === "Unpaid" ? (
          <p className="p-meta">بتتخصم من المرتب، ومحتاجة موافقة المدير العام كمان.</p>
        ) : null}
      </section>

      <label className="p-label">
        <span>
          ملاحظة لمديرك <small className="p-meta">(اختياري)</small>
        </span>
        <textarea
          name="reason"
          className="field"
          rows={3}
          maxLength={2000}
          dir="auto"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>

      <Notice error={state.error} />
      <div className="e-send">
        <Submit pending="جارٍ الإرسال…">ابعت الطلب</Submit>
        <span className="p-meta">هيروح لـ {goesTo}</span>
      </div>
    </form>
  );
}

export function WithdrawForm({ id }: { id: string }) {
  const [state, action] = useActionState<HrState, FormData>(withdrawLeave, {});
  return (
    <form action={action} className="e-send">
      <input type="hidden" name="leave" value={id} />
      <Submit pending="…" variant="outline">
        اسحب الطلب
      </Submit>
      <Notice error={state.error} message={state.message} />
    </form>
  );
}

/** The manager's answer. `full` is the request's own page; the short one, in lists, opens a box for the reason. */
export function AnswerForm({ id, name, full }: { id: string; name: string; full?: boolean }) {
  const [state, action] = useActionState<HrState, FormData>(answerRequest, {});
  const [refusing, setRefusing] = useState(false);
  const [reply, setReply] = useState("");
  if (state.ok) return <Notice message={state.message} />;
  const box = full || refusing;
  return (
    <form action={action} className={full ? "e-form" : "e-answer"}>
      <input type="hidden" name="leave" value={id} />
      {box ? (
        <label className="p-label e-reply">
          <span>
            كلمة لـ {name} <small className="p-meta">(لازم في الرفض)</small>
          </span>
          <textarea
            name="reply"
            className="field"
            rows={full ? 3 : 2}
            maxLength={2000}
            dir="auto"
            autoFocus={!full}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
          />
        </label>
      ) : null}
      <div className="e-buttons">
        {refusing && !full ? null : (
          <button type="submit" name="answer" value="yes" className="btn-primary p-submit h-btn">
            وافق
          </button>
        )}
        {box ? (
          <button type="submit" name="answer" value="no" className="btn-outline p-submit h-btn" disabled={!reply.trim()}>
            ارفض
          </button>
        ) : (
          <button type="button" className="btn-outline p-submit h-btn" onClick={() => setRefusing(true)}>
            ارفض
          </button>
        )}
        {refusing && !full ? (
          <button type="button" className="p-link e-back" onClick={() => setRefusing(false)}>
            رجوع
          </button>
        ) : null}
      </div>
      <Notice error={state.error} />
    </form>
  );
}
