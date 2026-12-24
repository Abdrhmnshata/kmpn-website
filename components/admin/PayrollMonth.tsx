import Link from "next/link";
import { hrSnapshot, isCurrent } from "@/lib/hr/data";
import { Empty } from "@/components/portal/Bits";
import { SourceErrors } from "@/components/admin/AdminBits";
import { MarkMonth, PayrollRowForm, PrepareMonth } from "@/components/admin/HrForms";
import { Money } from "@/components/admin/HrBits";
import { MonthTools, PayExtras } from "@/components/admin/PayExtras";
import { listItems, listLoans, listLocked, moreReady } from "@/lib/hr/more";
import { workingDays, type Holiday } from "@/lib/hr/types";
import { contractLabel, egp, monthLabel, shiftMonth } from "@/lib/hr/labels";

/** Days of `start..end` that fall in `month` ("YYYY-MM"), days off left out. */
function daysIn(month: string, start: string, end: string, holidays: Holiday[]) {
  const first = `${month}-01`;
  const last = `${shiftMonth(month, 1)}-01`;
  const a = start > first ? start : first;
  const lastDay = new Date(new Date(`${last}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
  const b = end < lastDay ? end : lastDay;
  return b >= a ? workingDays(a, b, holidays) : 0;
}

/**
 * A month's pay, for the director (/admin/hr/payroll) and the accountant
 * (/team/hr/payroll). The page that shows it checks who is asking first.
 */
export async function PayrollMonth({ base, month: asked, director = false }: { base: string; month?: string; director?: boolean }) {
  const [hr, more] = await Promise.all([hrSnapshot(), moreReady()]);
  const [items, loans, closed] = more ? await Promise.all([listItems(), listLoans(), listLocked()]) : [[], [], new Set<string>()];
  const month = asked && /^\d{4}-\d{2}$/.test(asked) ? asked : hr.month;
  const locked = closed.has(month);
  const rows = hr.payroll
    .filter((r) => r.month === month)
    .map((r) => ({ r, e: hr.employee(r.employeeId) }))
    .sort((a, b) => b.r.base - a.r.base);

  const unpaid = (employeeId: string | null) =>
    hr.leaves
      .filter((l) => l.status === "Approved" && l.type === "Unpaid" && l.employeeId === employeeId)
      .reduce((s, l) => s + daysIn(month, l.start, l.end, hr.holidays), 0);

  const covered = new Set(rows.map(({ r }) => r.employeeId));
  const missing = hr.team.filter((e) => isCurrent(e) && e.salary > 0 && !covered.has(e.id));

  const sum = (pick: (r: (typeof rows)[number]["r"]) => number) => rows.reduce((s, { r }) => s + pick(r), 0);
  const totals = {
    base: sum((r) => r.base),
    extra: sum((r) => r.bonus + r.overtime + r.items.reduce((s, l) => s + Math.max(0, l.amount), 0)),
    cut: sum(
      (r) =>
        (r.base / 30) * (r.penaltyDays + r.unpaidDays) +
        r.deductions +
        r.insurance +
        r.tax +
        r.items.reduce((s, l) => s + Math.max(0, -l.amount), 0),
    ),
    net: sum((r) => r.net),
  };
  const done = rows.filter(({ r }) => r.transfer === "Done").length;

  return (
    <>
      <SourceErrors errors={hr.errors} />
      <div className="h-month">
        <Link href={`${base}?month=${shiftMonth(month, -1)}`} className="p-link" aria-label="الشهر اللي فات">
          → {monthLabel(shiftMonth(month, -1))}
        </Link>
        <h2>{monthLabel(month)}</h2>
        <Link href={`${base}?month=${shiftMonth(month, 1)}`} className="p-link" aria-label="الشهر الجاي">
          {monthLabel(shiftMonth(month, 1))} ←
        </Link>
      </div>

      {rows.length ? (
        <>
          <div className="a-stats h-stats">
            <div className="card a-stat">
              <span className="a-stat-label">الأساسي</span>
              <strong className="num"><Money n={totals.base} /></strong>
            </div>
            <div className="card a-stat">
              <span className="a-stat-label">إضافات</span>
              <strong className="num"><Money n={totals.extra} sign="+" /></strong>
            </div>
            <div className="card a-stat">
              <span className="a-stat-label">خصومات وضرايب</span>
              <strong className="num"><Money n={totals.cut} sign="−" /></strong>
            </div>
            <div className="card a-stat a-stat-alert">
              <span className="a-stat-label">الصافي المطلوب تحويله</span>
              <strong className="num"><Money n={totals.net} /></strong>
              <span className="p-meta">
                {done} من {rows.length} اتحوّلوا
              </span>
            </div>
          </div>

          {locked ? (
            <p className="p-notice p-notice-ok">الشهر ده مقفول، ومفردات المرتب ظاهرة لكل موظف.</p>
          ) : more ? (
            <MonthTools month={month} director={director} ready={rows.every(({ r }) => r.final)} />
          ) : null}
          <div className="h-pr-list">
            {rows.map(({ r, e }) => (
              <PayrollRowForm
                key={r.id}
                row={{
                  id: r.id,
                  name: e?.name ?? "—",
                  position: e?.position ?? "",
                  bank: e?.bank ?? "",
                  type: e?.contract ? contractLabel(e.contract) : "",
                  base: r.base,
                  bonus: r.bonus,
                  overtime: r.overtime,
                  penaltyDays: r.penaltyDays,
                  deductions: r.deductions,
                  transfer: r.transfer,
                  final: r.final,
                  notes: r.notes,
                  unpaidLeave: unpaid(r.employeeId),
                  unpaidDays: r.unpaidDays,
                  insurance: r.insurance,
                  tax: r.tax,
                  items: r.items,
                  slip: `${base}/slip/${r.id}`,
                  more,
                  locked,
                }}
              />
            ))}
          </div>

          <div className="h-pr-foot">
            {locked ? null : <MarkMonth month={month} />}
            {missing.length && !locked ? (
              <div className="a-inline">
                <span className="p-meta">مش موجودين في الشهر ده: {missing.map((e) => e.name).join("، ")}</span>
                <PrepareMonth month={month} people={missing.length} />
              </div>
            ) : null}
          </div>
          <p className="p-meta h-foot">
            الصافي = الأساسي + الإضافات − (الأساسي ÷ 30 × أيام الجزاء والغياب بدون مرتب) − الخصومات والتأمينات والضريبة. «احسب من
            النظام» بيجيب الجزاءات المعتمدة والأوفرتايم والبنود والأقساط للسطور اللي مش نهائية. أيام الجزاء حسب KMPN
            Working Policy (تأخير +15 د = ربع يوم، +30 د = نص يوم، +ساعة = يوم، +ساعتين = يومين).
          </p>
        </>
      ) : (
        <section className="card p-card h-empty-month">
          <h2 className="p-sub">مرتبات {monthLabel(month)} لسه متجهّزتش</h2>
          <p className="p-meta">
            الزرار هيعمل سطر لكل واحد شغّال في الفريق ({missing.length}) بمرتبه الأساسي (
            <span className="num">{egp(missing.reduce((s, e) => s + e.salary, 0))}</span>)، وبعدها تكتب البونص
            والجزاءات وتعلّم على اللي اتحوّل.
          </p>
          {missing.length ? <PrepareMonth month={month} people={missing.length} /> : <Empty>مفيش حد في الفريق بمرتب.</Empty>}
        </section>
      )}
      {more ? (
        <PayExtras
          month={month}
          locked={locked}
          director={director}
          people={hr.team.map((e) => ({ id: e.id, name: e.name }))}
          items={items}
          loans={loans}
          payroll={hr.payroll}
        />
      ) : null}
    </>
  );
}
