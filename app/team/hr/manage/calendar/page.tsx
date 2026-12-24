import Link from "next/link";
import { Calendar } from "@/components/hr/HrParts";
import { requireManager } from "@/lib/hr/me";
import { listHolidays, listLeaves } from "@/lib/hr/store";
import { dayRange } from "@/lib/hr/labels";
import { addDays, today } from "@/lib/hr/types";

/** Two weeks of the team, from this week's Sunday or ?from=. */
export default async function TeamCalendarPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const [{ from }, me] = await Promise.all([searchParams, requireManager()]);
  const [leaves, holidays] = await Promise.all([listLeaves(), listHolidays()]);
  const now = today();
  const sunday = addDays(now, -new Date(`${now}T00:00:00Z`).getUTCDay());
  const start = from && /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(from) ? addDays(from, 0) : sunday;
  const end = addDays(start, 13);
  return (
    <>
      <div className="e-cal-top">
        <header className="p-head">
          <h1>تقويم الفريق</h1>
          <p>{dayRange(start, end)}</p>
        </header>
        <nav className="work-chips" aria-label="تنقّل في التقويم">
          <Link href={`/team/hr/manage/calendar?from=${addDays(start, -14)}`} className="work-chip">
            اللي فات
          </Link>
          <Link href="/team/hr/manage/calendar" className="work-chip" aria-current={start === sunday ? "page" : undefined}>
            النهارده
          </Link>
          <Link href={`/team/hr/manage/calendar?from=${addDays(start, 14)}`} className="work-chip">
            اللي جاي
          </Link>
        </nav>
      </div>
      <section className="card p-card">
        <Calendar start={start} end={end} today={now} people={me.reports} leaves={leaves} holidays={holidays} />
        <p className="e-legend p-meta">
          <span className="e-key e-bar-ok">اتوافق عليها</span>
          <span className="e-key e-bar-wait">مستنية</span>
          <span className="e-key e-bar-home">من البيت</span>
          <span className="e-key e-day-holiday">إجازة رسمية</span>
          <span className="e-key e-day-off">جمعة وسبت</span>
        </p>
      </section>
    </>
  );
}
