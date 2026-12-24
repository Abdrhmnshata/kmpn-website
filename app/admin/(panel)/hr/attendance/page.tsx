import Link from "next/link";
import { Empty, Status } from "@/components/portal/Bits";
import { SourceErrors } from "@/components/admin/AdminBits";
import { Act } from "@/components/hr/Act";
import { Card, Fold, In, NeedsMore, Num, Pick, Table } from "@/components/hr/Fields";
import { DayList, MonthNav, areaText, dayStatus, times } from "@/components/hr/MoreParts";
import { decidePenalty, reopenPenalty, writeAttendance } from "@/app/admin/hr-more-actions";
import { requireAdmin } from "@/lib/admin/auth";
import { penaltyDays, spell, undecided } from "@/lib/hr/attendance";
import { hrSnapshot } from "@/lib/hr/data";
import { isMonth } from "@/lib/hr/form";
import { CLOCK_METHOD, longDate, monthLabel } from "@/lib/hr/labels";
import { listLocked, moreReady } from "@/lib/hr/more";
import { judgeMonth } from "@/lib/hr/month";

export const dynamic = "force-dynamic";
export const metadata = { title: "الحضور · الموارد البشرية" };

/** Who came, and what the policy says about it: nothing is taken before the director approves it here. */
export default async function HrAttendancePage({ searchParams }: { searchParams: Promise<{ month?: string; person?: string }> }) {
  await requireAdmin();
  if (!(await moreReady())) return <NeedsMore />;
  const [q, hr] = await Promise.all([searchParams, hrSnapshot({ payroll: false })]);
  const month = isMonth(q.month ?? "") ? q.month! : hr.month;
  const [m, locked] = await Promise.all([judgeMonth(month, hr.current, hr.leaves, hr.holidays), listLocked()]);
  const closed = locked.has(month);
  const waiting = closed ? [] : m.rows.flatMap((r) => undecided(r.person.id, r.days, m.penalties).map((x) => ({ ...x, person: r.person })));
  const decided = m.penalties.filter((p) => p.day.startsWith(month));
  const one = m.rows.find((r) => r.person.id === q.person);
  const everyone = hr.current.map((e) => [e.id, e.name] as const);

  return (
    <>
      <SourceErrors errors={hr.errors} />
      {m.rules.clock.method === "off" ? (
        <div className="p-banner h-banner">
          <strong>تسجيل الحضور مقفول.</strong> اختار طريقة التحقق من{" "}
          <Link href="/admin/hr/settings" className="p-link">
            الإعدادات
          </Link>{" "}
          والزرار هيظهر للفريق. لحد ما تفتحه محدش بيتحسب عليه غياب ولا تأخير.
        </div>
      ) : null}
      <MonthNav base="/admin/hr/attendance" month={month} query={one ? `&person=${one.person.id}` : ""} />
      {closed ? <p className="p-meta">مرتبات {monthLabel(month)} مقفولة، فالحضور والجزاءات مبقوش بيتعدّلوا.</p> : null}

      {one ? (
        <Card
          title={one.person.name}
          note={
            <Link href={`/admin/hr/attendance?month=${month}`} className="p-link">
              كل الفريق ←
            </Link>
          }
        >
          <DayList days={one.days} />
        </Card>
      ) : (
        <>
          {month === hr.month && m.rows.length ? (
            <Card title="النهارده" note={`${longDate(hr.today)} · التحقق: ${CLOCK_METHOD[m.rules.clock.method]}`}>
              <div className="e-lines">
                {m.rows.map((r) => (
                  <div key={r.person.id} className="e-line">
                    <span className="e-line-main">
                      <strong>{r.person.name}</strong>
                      <span className="p-meta">
                        {r.today?.record ? times(r.today) : "—"}
                        {r.today?.late ? ` · تأخير ${spell(r.today.late)}` : ""}
                      </span>
                    </span>
                    {r.today ? dayStatus(r.today) : null}
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          <Card title={waiting.length ? `جزاءات مستنية قرارك (${waiting.length})` : "جزاءات مستنية قرارك"} note={`أقصى خصم في الشهر ${m.rules.cap} أيام، من غير الغياب`}>
            {waiting.length ? (
              <>
                <p className="p-meta">
                  دي محسوبة من سياسة التأخير، ومش بتتخصم غير لما تعتمدها. قانون العمل بيطلب إخطار الموظف وسماع أقواله قبل الخصم.
                </p>
                <div className="e-lines">
                  {waiting.map((x) => (
                    <div key={`${x.person.id}${x.day}${x.area}`} className="e-ask">
                      <span className="e-line-main">
                        <strong>
                          {x.person.name}: {areaText(x.area, x.minutes)}
                        </strong>
                        <span className="p-meta">
                          {longDate(x.day)}
                          {x.record ? ` · ${times(x)}` : ""}
                        </span>
                      </span>
                      <Act
                        action={decidePenalty}
                        hidden={{ employee: x.person.id, day: x.day, area: x.area, minutes: x.minutes }}
                        className="h-answer"
                        buttons={[
                          { label: "اعتمد", name: "answer", value: "yes" },
                          { label: "اعفيه", name: "answer", value: "no", outline: true },
                        ]}
                      >
                        <input name="days" className="field num hx-days" defaultValue={x.days} inputMode="decimal" dir="ltr" aria-label="أيام الخصم" />
                      </Act>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <Empty>مفيش حاجة مستنية.</Empty>
            )}
          </Card>

          {m.rows.length ? (
            <Card title={`ملخص ${monthLabel(month)}`} note="دوس على الاسم تشوف أيامه">
              <Table
                head={["الاسم", "حضور", "تأخير", "غياب", "ساعات", "أيام جزاء"]}
                rows={m.rows.map((r) => [
                  <Link key="n" href={`/admin/hr/attendance?month=${month}&person=${r.person.id}`} className="p-link">
                    {r.person.name}
                  </Link>,
                  r.here,
                  r.late ? `${r.late} (${spell(r.lateMinutes)})` : 0,
                  r.absent,
                  spell(r.worked),
                  penaltyDays(r.person.id, month, m.penalties, m.rules.cap).total,
                ])}
              />
            </Card>
          ) : (
            <Empty>الحضور بيتابع الدوام الكامل بس، ومفيش حد متحدد كده. تقدر تغيّرها لكل واحد من ملفه.</Empty>
          )}

          {decided.length ? (
            <Card title="قرارات الشهر">
              <div className="e-lines">
                {decided.map((p) => (
                  <div key={p.id} className="e-ask">
                    <span className="e-line-main">
                      <strong>
                        {hr.employee(p.employeeId)?.name ?? "—"}: {areaText(p.area, p.minutes)}
                      </strong>
                      <span className="p-meta">
                        {longDate(p.day)}
                        {p.reason ? ` · ${p.reason}` : ""} · {p.decidedBy}
                      </span>
                    </span>
                    <Status label={p.status === "Approved" ? `${p.days} يوم` : "معفي"} tone={p.status === "Approved" ? "bad" : "off"} />
                    {closed ? null : <Act action={reopenPenalty} hidden={{ id: p.id }} className="h-answer" buttons={[{ label: "ارجع فيه", outline: true }]} />}
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </>
      )}

      {closed ? null : (
        <>
          <Fold title="+ سجّل حضور يوم بإيدك">
            <Act action={writeAttendance} buttons={[{ label: "سجّل" }]} reset>
              <div className="h-fields">
                <Pick label="الموظف" name="employee" options={everyone} empty="اختار…" defaultValue={one?.person.id ?? ""} required />
                <In label="اليوم" name="day" type="date" max={hr.today} required />
                <In label="حضور" name="in" type="time" required />
                <In label="انصراف" name="out" type="time" />
              </div>
              <p className="p-meta">بيحل محل المتسجّل في اليوم ده، وقرارات التأخير والغياب بتاعته بتتشال وتتحسب من جديد.</p>
            </Act>
          </Fold>
          <Fold title="+ جزاء بسبب تاني">
            <Act action={decidePenalty} hidden={{ area: "manual" }} buttons={[{ label: "سجّل الجزاء" }]} reset>
              <div className="h-fields">
                <Pick label="الموظف" name="employee" options={everyone} empty="اختار…" defaultValue="" required />
                <In label="اليوم" name="day" type="date" defaultValue={hr.today} required />
                <Num label="أيام الخصم (لحد 5)" name="days" required />
                <In label="السبب" name="reason" wide required dir="auto" />
              </div>
            </Act>
          </Fold>
        </>
      )}
    </>
  );
}
