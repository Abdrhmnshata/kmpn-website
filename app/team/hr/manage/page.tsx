import Link from "next/link";
import { Empty, Status } from "@/components/portal/Bits";
import { Face, Warn, clashText, firstName } from "@/components/hr/HrParts";
import { AnswerForm } from "@/components/hr/LeaveRequest";
import { requireManager } from "@/lib/hr/me";
import { TeamAsks } from "@/components/hr/TeamAsks";
import { clockTime } from "@/lib/hr/attendance";
import { listAttendance, orEmpty } from "@/lib/hr/more";
import { listHolidays, listLeaves } from "@/lib/hr/store";
import { isLive, leaveOn, waitsFor } from "@/lib/hr/team";
import { LEAVE_TYPE, dayRange, daysLabel, departmentLabel, longDate } from "@/lib/hr/labels";
import { addDays, eachDay, isWeekend, today } from "@/lib/hr/types";

/** The manager's morning: what waits for an answer, and who is here. */
export default async function ManagerToday() {
  const me = await requireManager();
  const [leaves, holidays] = await Promise.all([listLeaves(), listHolidays()]);
  const now = today();
  const came = new Map((await orEmpty(() => listAttendance(now, now))).map((a) => [a.employeeId, clockTime(a.inAt)]));
  const waiting = leaves
    .filter((l) => l.status === "Pending" && waitsFor(l, me.people)?.id === me.person.id)
    .sort((a, b) => a.start.localeCompare(b.start));
  const nameOf = (id: string) => me.reports.find((p) => p.id === id)?.name ?? "—";
  const holiday = new Map(holidays.map((h) => [h.day, h.name]));
  const week = eachDay(now, addDays(now, 8)).filter((d) => !isWeekend(d)).slice(0, 5);
  const onDay = (d: string) =>
    holiday.get(d) ??
    (leaves
      .filter((l) => isLive(l) && l.start <= d && l.end >= d && me.reports.some((p) => p.id === l.employeeId))
      .map((l) => `${firstName(nameOf(l.employeeId))} ${l.type === "Remote" ? "من البيت" : "إجازة"}${l.status === "Pending" ? " (لسه مستنية)" : ""}`)
      .join("، ") ||
      "الكل موجود");

  return (
    <>
      <header className="p-head">
        <h1>الفريق النهارده</h1>
        <p>{longDate(now)}</p>
      </header>
      <section className="card p-card">
        <h2 className="e-h2">{waiting.length ? `مستني ردّك (${waiting.length})` : "مفيش إجازات مستنية ردّك"}</h2>
        {waiting.length ? (
          <div className="e-lines">
            {waiting.map((l) => {
              const clash = clashText(l, leaves, me.people, holidays);
              const name = nameOf(l.employeeId);
              return (
                <div key={l.id} className="e-ask">
                  <Face name={name} />
                  <Link href={`/team/hr/manage/requests/${l.id}`} className="e-line-main">
                    <strong>{name}</strong>
                    <span className="p-meta">
                      {LEAVE_TYPE[l.type]}، {daysLabel(l.days)}، {dayRange(l.start, l.end)}
                    </span>
                    {clash ? <Warn>{clash}</Warn> : null}
                  </Link>
                  <AnswerForm id={l.id} name={firstName(name)} />
                </div>
              );
            })}
          </div>
        ) : null}
      </section>
      <TeamAsks me={me} />
      <div className="e-cols">
        <section className="card p-card">
          <h2 className="e-h2">الفريق دلوقتي</h2>
          <div className="e-lines">
            {me.reports.map((p) => {
              const l = leaveOn(leaves, p.id, now);
              return (
                <Link key={p.id} href={`/team/hr/manage/people/${p.id}`} className="e-line">
                  <Face name={p.name} />
                  <span className="e-line-main">
                    <strong>{p.name}</strong>
                    <span className="p-meta">{departmentLabel(p.department)}</span>
                  </span>
                  {l ? (
                    <Status label={l.type === "Annual" ? "إجازة" : LEAVE_TYPE[l.type]} tone={l.type === "Remote" ? "info" : "warn"} />
                  ) : came.get(p.id) ? (
                    <Status label={`حضر ${came.get(p.id)}`} tone="ok" />
                  ) : (
                    <Status label="مفيش إجازة" tone="ok" />
                  )}
                </Link>
              );
            })}
          </div>
        </section>
        <section className="card p-card">
          <div className="p-card-head">
            <h2 className="e-h2">أيام الشغل الجاية</h2>
            <Link href="/team/hr/manage/calendar" className="p-link">
              التقويم ←
            </Link>
          </div>
          {week.length ? <ul className="e-week">{week.map((d) => (
            <li key={d}>
              <strong>{longDate(d)}</strong>
              <span>{onDay(d)}</span>
            </li>
          ))}</ul> : <Empty>—</Empty>}
        </section>
      </div>
    </>
  );
}
