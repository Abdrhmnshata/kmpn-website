import Link from "next/link";
import { Empty } from "@/components/portal/Bits";
import { BalanceCard, LeaveLine, firstName } from "@/components/hr/HrParts";
import { requireEmployee } from "@/lib/hr/me";
import { listHolidays, listLeaves } from "@/lib/hr/store";
import { balanceOf } from "@/lib/hr/balance";
import { waitsFor } from "@/lib/hr/team";
import { dayRange, daysLabel, longDate } from "@/lib/hr/labels";
import { CASUAL_MAX, addDays, today } from "@/lib/hr/types";

/** Mine: what is left, what is waiting, and what is coming. */
export default async function MyHr() {
  const me = await requireEmployee();
  const [leaves, holidays] = await Promise.all([listLeaves(), listHolidays()]);
  const now = today();
  const p = me.person;
  const mine = leaves.filter((l) => l.employeeId === p.id);
  const b = balanceOf(p, leaves, now);
  const open = mine.filter((l) => l.status === "Pending" || (l.status === "Approved" && l.end >= now));

  // Teammates under the same manager: that they are away and when, never the kind of leave.
  const mates = new Map(
    me.people.filter((x) => x.id !== p.id && p.managerId && x.managerId === p.managerId).map((x) => [x.id, x.name]),
  );
  const until = addDays(now, 45);
  const soon = [
    ...holidays.filter((h) => h.day >= now && h.day <= until).map((h) => ({ key: h.day, at: h.day, title: h.name, when: longDate(h.day), note: "إجازة رسمية" })),
    ...leaves
      .filter((l) => mates.has(l.employeeId) && l.status === "Approved" && l.type !== "Remote" && l.end >= now && l.start <= until)
      .map((l) => ({ key: l.id, at: l.start, title: `${mates.get(l.employeeId)} إجازة`, when: dayRange(l.start, l.end), note: "من فريقك" })),
  ]
    .sort((a, z) => a.at.localeCompare(z.at))
    .slice(0, 6);

  return (
    <>
      <header className="p-head">
        <h1>أهلًا يا {firstName(p.name)}</h1>
      </header>
      <div className="e-cols">
        <div className="e-col">
          <BalanceCard b={b} mine />
          <Link href="/team/hr/new" className="btn-primary e-cta">
            + اطلب إجازة
          </Link>
          <div className="e-pair">
            {b.allowance ? (
              <div className="card p-card">
                <strong>
                  عارضة: <span className="num">{Math.max(0, b.casualLeft)}</span> من {CASUAL_MAX}
                </strong>
                <span className="p-meta">من ضمن السنوي</span>
              </div>
            ) : null}
            <div className="card p-card">
              <strong>مرضي: {b.sick ? daysLabel(b.sick) : "مفيش"}</strong>
              <span className="p-meta">السنة دي</span>
            </div>
          </div>
        </div>
        <div className="e-col">
          <section className="card p-card">
            <h2 className="e-h2">طلباتك الحالية</h2>
            {open.length ? (
              <div className="e-lines">
                {open.map((l) => (
                  <LeaveLine key={l.id} leave={l} href={`/team/hr/requests/${l.id}`} waiting={firstName(waitsFor(l, me.people)?.name ?? "الإدارة")} />
                ))}
              </div>
            ) : (
              <Empty>مفيش طلبات.</Empty>
            )}
          </section>
          {soon.length ? (
            <section className="card p-card">
              <h2 className="e-h2">قريب</h2>
              <ul className="e-lines">
                {soon.map((s) => (
                  <li key={s.key} className="e-line">
                    <span className="e-line-main">
                      <strong>{s.title}</strong>
                      <span className="p-meta">{s.when}</span>
                    </span>
                    <span className="p-meta">{s.note}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
