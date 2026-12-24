import Link from "next/link";
import { Status } from "@/components/portal/Bits";
import type { Balance } from "@/lib/hr/balance";
import { LEAVE_STATUS, LEAVE_TYPE, dayRange, daysLabel, departmentLabel, shortDate } from "@/lib/hr/labels";
import { eachDay, isWeekend, type Holiday, type Leave, type Person } from "@/lib/hr/types";
import { clashes, isLive } from "@/lib/hr/team";

/** Pieces shared by the team's HR pages (/team/hr). */

export const firstName = (name: string) => name.trim().split(/\s+/)[0];

export function Face({ name, big, me }: { name: string; big?: boolean; me?: boolean }) {
  return (
    <span className={`e-face${big ? " e-face-big" : ""}${me ? " e-face-me" : ""}`} aria-hidden="true">
      {name.trim().charAt(0)}
    </span>
  );
}

/** What a balance or a request holds, one line each. */
export function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="e-facts">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The year's annual leave as a big number and one square a day. */
export function BalanceCard({ b, mine }: { b: Balance; mine?: boolean }) {
  if (b.allowance === null || b.left === null) {
    return (
      <section className="card p-card">
        <h2 className="e-h2">رصيد السنوي</h2>
        <p className="p-meta">{b.why}.</p>
      </section>
    );
  }
  const used = Math.min(b.used, b.allowance);
  const cells = Math.min(Math.ceil(b.allowance), 60);
  const kind = (i: number) => (i < used ? "used" : i < used + b.pending ? "wait" : "left");
  return (
    <section className="card p-card">
      <div className="e-balance">
        <strong className="num">{b.left}</strong>
        <span className="e-balance-of">{mine ? "يوم إجازة لسه معاك" : "يوم فاضل"}</span>
        <span className="p-meta">
          من <span className="num">{b.allowance}</span>
        </span>
      </div>
      <div className="e-cells" aria-hidden="true">
        {Array.from({ length: cells }, (_, i) => (
          <span key={i} className={`e-cell-${kind(i)}`} />
        ))}
      </div>
      <p className="e-legend p-meta">
        <span className="e-key e-cell-used">
          استخدمت <span className="num">{b.used}</span>
        </span>
        {b.pending ? (
          <span className="e-key e-cell-wait">
            مستني موافقة <span className="num">{b.pending}</span>
          </span>
        ) : null}
        {b.pending ? (
          <span className="e-key e-cell-left">
            هيفضل <span className="num">{b.left - b.pending}</span>
          </span>
        ) : null}
      </p>
      {b.allowance === 0 ? <p className="p-meta">{b.why}.</p> : null}
    </section>
  );
}

/** A request's state, naming who it waits for. */
export function LeaveStatus({ leave, waiting }: { leave: Leave; waiting?: string }) {
  const [label, tone] = LEAVE_STATUS[leave.status];
  return <Status label={leave.status === "Pending" && waiting ? `مستنية ${waiting}` : label} tone={tone} />;
}

/** "سنوية، 3 أيام" over its dates, linked to the request. */
export function LeaveLine({ leave, href, waiting }: { leave: Leave; href?: string; waiting?: string }) {
  const body = (
    <>
      <span className="e-line-main">
        <strong>
          {LEAVE_TYPE[leave.type]}، <span className="num">{daysLabel(leave.days)}</span>
        </strong>
        <span className="p-meta">{dayRange(leave.start, leave.end)}</span>
      </span>
      <LeaveStatus leave={leave} waiting={waiting} />
    </>
  );
  return href ? (
    <Link href={href} className="e-line">
      {body}
    </Link>
  ) : (
    <div className="e-line">{body}</div>
  );
}

/** Who else is away on these days, in one sentence; null when no one is. */
export function clashText(l: Leave, leaves: readonly Leave[], people: readonly Person[], holidays: readonly Holiday[]) {
  const { others, emptyDays } = clashes(l, leaves, people, holidays);
  if (!others.length) return null;
  const who = others.map((o) => `${firstName(o.person.name)} (${daysLabel(o.days.length)})`).join("، ");
  if (!emptyDays.length) return `إجازات في نفس الأيام: ${who}`;
  const person = people.find((p) => p.id === l.employeeId);
  const when = emptyDays.length > 3 ? daysLabel(emptyDays.length) : emptyDays.map((d) => shortDate(d)).join("، ");
  return `مفيش حد هيبقى موجود في قسم ${departmentLabel(person?.department ?? "")} (${when}). ${who}`;
}

export function Warn({ children }: { children: React.ReactNode }) {
  return (
    <p className="e-warn">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4 2.5 20h19L12 4Z" />
        <path d="M12 10v4M12 17v.5" />
      </svg>
      {children}
    </p>
  );
}

const LETTER = ["ح", "ن", "ت", "ر", "خ", "ج", "س"];
export const dayLetter = (day: string) => LETTER[new Date(`${day}T00:00:00Z`).getUTCDay()];

/** Who is away when: a row a person, a column a day. */
export function Calendar({
  start,
  end,
  today,
  people,
  leaves,
  holidays,
}: {
  start: string;
  end: string;
  today: string;
  people: readonly Person[];
  leaves: readonly Leave[];
  holidays: readonly Holiday[];
}) {
  const days = eachDay(start, end);
  const holiday = new Map(holidays.map((h) => [h.day, h.name]));
  const kind = (d: string) => (holiday.has(d) ? " e-day-holiday" : isWeekend(d) ? " e-day-off" : "");
  const col = (d: string) => days.indexOf(d) + 2;
  return (
    <div className="e-cal-scroll">
      <div className="e-cal" role="table" aria-label="تقويم الإجازات" style={{ "--days": days.length } as React.CSSProperties}>
        <div className="e-cal-row e-cal-head" role="row">
          <span role="columnheader" />
          {days.map((d) => (
            <span
              key={d}
              role="columnheader"
              title={holiday.get(d)}
              className={`e-day${kind(d)}${d === today ? " e-day-today" : ""}`}
            >
              {dayLetter(d)}
              <strong className="num">{Number(d.slice(8))}</strong>
            </span>
          ))}
        </div>
        {people.map((p) => (
          <div key={p.id} className="e-cal-row" role="row">
            <span className="e-cal-who" role="rowheader">
              <strong>{p.name}</strong>
              <span className="p-meta">{departmentLabel(p.department)}</span>
            </span>
            {days.map((d) => (
              <span key={d} className={`e-day-cell${kind(d)}`} style={{ gridColumn: col(d) }} aria-hidden="true" />
            ))}
            {leaves
              .filter((l) => l.employeeId === p.id && isLive(l) && l.start <= end && l.end >= start)
              .map((l) => {
                const a = l.start > start ? l.start : start;
                const b = l.end < end ? l.end : end;
                const look = l.status === "Pending" ? "wait" : l.type === "Remote" ? "home" : "ok";
                return (
                  <span
                    key={l.id}
                    role="cell"
                    className={`e-bar e-bar-${look}`}
                    style={{ gridColumn: `${col(a)} / ${col(b) + 1}` }}
                    title={`${LEAVE_TYPE[l.type]} · ${dayRange(l.start, l.end)}${look === "wait" ? " · مستنية" : ""}`}
                  >
                    {l.type === "Remote" ? "بيت" : LEAVE_TYPE[l.type]}
                  </span>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}
