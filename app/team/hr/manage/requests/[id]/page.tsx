import { notFound } from "next/navigation";
import { Calendar, Face, Facts, LeaveStatus, Warn, clashText, firstName } from "@/components/hr/HrParts";
import { AnswerForm } from "@/components/hr/LeaveRequest";
import { requireManager } from "@/lib/hr/me";
import { listHolidays, listLeaves } from "@/lib/hr/store";
import { balanceOf } from "@/lib/hr/balance";
import { clashes, waitsFor } from "@/lib/hr/team";
import { LEAVE_TYPE, dayRange, dayTime, daysLabel } from "@/lib/hr/labels";
import { addDays, today } from "@/lib/hr/types";

/** One request from a direct report: who else is away, the balance, and the answer. */
export default async function DecisionPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, me] = await Promise.all([params, requireManager()]);
  const [leaves, holidays] = await Promise.all([listLeaves(), listHolidays()]);
  const l = leaves.find((x) => x.id === id);
  const person = me.reports.find((p) => p.id === l?.employeeId);
  if (!l || !person) notFound();

  const toAnswer = l.status === "Pending" && waitsFor(l, me.people)?.id === me.person.id;
  const b = balanceOf(person, leaves, l.start);
  const fromAnnual = (l.type === "Annual" || l.type === "Emergency") && b.left !== null;
  // The calendar holds direct reports only; the warning also counts the rest of the department.
  const team = [person, ...clashes(l, leaves, me.reports, holidays).others.map((o) => o.person)];
  const clash = clashText(l, leaves, me.people, holidays);
  const from = addDays(l.start, -1);
  const to = addDays(l.end, 2) > addDays(from, 20) ? addDays(from, 20) : addDays(l.end, 2);

  return (
    <>
      <header className="e-who">
        <Face name={person.name} big />
        <div className="p-head">
          <h1>إجازة {person.name}</h1>
          <p>
            {LEAVE_TYPE[l.type]}، {dayRange(l.start, l.end)}
          </p>
        </div>
        <LeaveStatus leave={l} waiting={toAnswer ? "ردّك" : "المدير العام"} />
      </header>
      <div className="e-cols e-cols-wide">
        <div className="e-col">
          <section className="card p-card">
            <h2 className="e-h2">مين تاني إجازة في الأيام دي؟</h2>
            {clash ? <Warn>{clash}</Warn> : <p className="p-meta">محدش من فريقك.</p>}
            <Calendar start={from} end={to} today={today()} people={team} leaves={leaves} holidays={holidays} />
          </section>
          {toAnswer ? (
            <section className="card p-card">
              <h2 className="e-h2">قرارك</h2>
              <AnswerForm id={l.id} name={firstName(person.name)} full />
              <p className="p-meta">
                {l.type === "Unpaid" ? "بدون مرتب: بعد موافقتك بيروح للمدير العام." : "ردّك نهائي، والرصيد بيتخصم لوحده."}
              </p>
            </section>
          ) : null}
        </div>
        <section className="card p-card">
          <h2 className="e-h2">الطلب</h2>
          <Facts
            rows={[
              ["أيام الشغل", daysLabel(l.days)],
              ...(fromAnnual ? ([["الرصيد دلوقتي", `${b.left} من ${b.allowance}`]] as [string, React.ReactNode][]) : []),
              ...(fromAnnual && l.status === "Pending"
                ? ([["بعد الموافقة", daysLabel(b.left! - l.days)]] as [string, React.ReactNode][])
                : []),
              ["اتبعت", dayTime(l.created)],
              ...(l.reply ? ([["الرد", l.reply]] as [string, React.ReactNode][]) : []),
            ]}
          />
          {l.reason ? <p className="e-quote">«{l.reason}»</p> : null}
        </section>
      </div>
    </>
  );
}
