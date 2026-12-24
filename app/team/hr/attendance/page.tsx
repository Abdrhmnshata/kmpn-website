import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead, Status } from "@/components/portal/Bits";
import { Card } from "@/components/hr/Fields";
import { DayList, MonthNav, areaText } from "@/components/hr/MoreParts";
import { spell } from "@/lib/hr/attendance";
import { isMonth } from "@/lib/hr/form";
import { longDate } from "@/lib/hr/labels";
import { requireEmployee } from "@/lib/hr/me";
import { moreReady } from "@/lib/hr/more";
import { judgeMonth } from "@/lib/hr/month";
import { listHolidays, listLeaves } from "@/lib/hr/store";
import { thisMonth } from "@/lib/hr/types";

/** My own days: when I came and left, and what was decided on them. */
export default async function MyAttendancePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireEmployee();
  if (!(await moreReady())) notFound();
  const [{ month: asked = "" }, leaves, holidays] = await Promise.all([searchParams, listLeaves(), listHolidays()]);
  const month = isMonth(asked) ? asked : thisMonth();
  const m = await judgeMonth(month, [me.person], leaves, holidays, me.person.id);
  const mine = m.rows[0];
  const decided = m.penalties.filter((p) => p.employeeId === me.person.id && p.day.startsWith(month));
  return (
    <>
      <PageHead title="حضوري" lead={mine ? `${mine.here} يوم حضور، ${spell(mine.worked)} شغل${mine.late ? `، ${mine.late} تأخير` : ""}` : "حسابك مش مطلوب منه تسجيل حضور."} />
      <MonthNav base="/team/hr/attendance" month={month} />
      {mine ? (
        <>
          <div className="hx-tools">
            <Link href="/team/hr/ask?kind=correction" className="btn-outline p-submit h-btn">
              صحّح يوم
            </Link>
            <Link href="/team/hr/ask?kind=permission" className="btn-outline p-submit h-btn">
              اطلب إذن
            </Link>
          </div>
          <Card title="الأيام">
            <DayList days={mine.days} />
          </Card>
        </>
      ) : null}
      {decided.length ? (
        <Card title="جزاءات الشهر" note="لو شايف قرار غلط، كلّم الإدارة">
          <div className="e-lines">
            {decided.map((p) => (
              <div key={p.id} className="e-line">
                <span className="e-line-main">
                  <strong>{areaText(p.area, p.minutes)}</strong>
                  <span className="p-meta">
                    {longDate(p.day)}
                    {p.reason ? ` · ${p.reason}` : ""}
                  </span>
                </span>
                <Status label={p.status === "Approved" ? `${p.days} يوم` : "معفي"} tone={p.status === "Approved" ? "bad" : "ok"} />
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}
