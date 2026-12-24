import Link from "next/link";
import { Empty } from "@/components/portal/Bits";
import { BalanceCard, LeaveLine, firstName } from "@/components/hr/HrParts";
import { requireEmployee } from "@/lib/hr/me";
import { listHolidays, listLeaves } from "@/lib/hr/store";
import { balanceOf } from "@/lib/hr/balance";
import { waitsFor } from "@/lib/hr/team";
import { dayRange, daysLabel, longDate } from "@/lib/hr/labels";
import { CASUAL_MAX, addDays, today } from "@/lib/hr/types";
import { ClockCard } from "@/components/hr/ClockCard";
import { RequestLine } from "@/components/hr/MoreParts";
import { clockTime, isTracked } from "@/lib/hr/attendance";
import { currentRules, listAttendance, listDetails, listNotices, listRequests, moreReady } from "@/lib/hr/more";
import { nowMinutes } from "@/lib/hr/month";
import { leaveOn } from "@/lib/hr/team";

/** Mine: what is left, what is waiting, and what is coming. */
export default async function MyHr() {
  const me = await requireEmployee();
  const [leaves, holidays] = await Promise.all([listLeaves(), listHolidays()]);
  const now = today();
  const p = me.person;
  const mine = leaves.filter((l) => l.employeeId === p.id);
  const b = balanceOf(p, leaves, now);
  const open = mine.filter((l) => l.status === "Pending" || (l.status === "Approved" && l.end >= now));

  const more = (await moreReady())
    ? await Promise.all([currentRules(), listDetails(), listNotices(), listRequests(), listAttendance(addDays(now, -1), now, p.id)])
    : null;
  const [rules, details, notices, requests, days] = more ?? [null, null, [], [], []];
  const clocks = rules && rules.clock.method !== "off" && isTracked(p, details?.get(p.id)?.clocks);
  // Before 5 in the morning, last evening may still be open.
  const late = nowMinutes() < 300 ? days.find((d) => d.day < now && d.inAt && !d.outAt) : undefined;
  const record = days.find((d) => d.day === now) ?? late;
  const asked = requests.filter((r) => r.employeeId === p.id && r.status === "Pending");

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
      {notices.map((n) => (
        <div key={n.id} className="p-banner">
          <strong>{n.title}</strong> {n.body}
        </div>
      ))}
      {clocks ? (
        <ClockCard
          inAt={clockTime(record?.inAt ?? null)}
          outAt={clockTime(record?.outAt ?? null)}
          place={rules.clock.method === "place" && leaveOn(leaves, p.id, now)?.type !== "Remote"}
        />
      ) : null}
      <div className="e-cols">
        <div className="e-col">
          <BalanceCard b={b} mine />
          <Link href="/team/hr/new" className="btn-primary e-cta">
            + اطلب إجازة
          </Link>
          {more ? (
            <Link href="/team/hr/ask" className="btn-outline e-cta">
              إذن، أوفرتايم، مصاريف، سلفة أو خطاب
            </Link>
          ) : null}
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
            {open.length || asked.length ? (
              <div className="e-lines">
                {asked.map((r) => (
                  <RequestLine key={r.id} r={r} waiting={firstName(waitsFor(r, me.people)?.name ?? "الإدارة")} />
                ))}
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
