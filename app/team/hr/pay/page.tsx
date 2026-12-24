import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, PageHead } from "@/components/portal/Bits";
import { Card } from "@/components/hr/Fields";
import { egp, monthLabel } from "@/lib/hr/labels";
import { requireEmployee } from "@/lib/hr/me";
import { listLoans, listLocked, moreReady } from "@/lib/hr/more";
import { loanPaid } from "@/lib/hr/pay";
import { payrollOf } from "@/lib/hr/store";

/** My own payslips, a month at a time once it is closed. Only my rows are read. */
export default async function MyPayPage() {
  const me = await requireEmployee();
  if (!(await moreReady())) notFound();
  const [rows, locked, loans] = await Promise.all([payrollOf(me.person.id), listLocked(), listLoans()]);
  const shown = rows.filter((r) => locked.has(r.month));
  const mine = loans.filter((l) => l.employeeId === me.person.id && l.status === "Active");
  return (
    <>
      <PageHead title="مرتبي" lead="محدش غيرك وغير الإدارة والحسابات بيشوف الصفحة دي." />
      <Card title="مفردات المرتب">
        {shown.length ? (
          <div className="e-lines">
            {shown.map((r) => (
              <Link key={r.id} href={`/team/hr/pay/${r.month}`} className="e-line">
                <span className="e-line-main">
                  <strong>{monthLabel(r.month)}</strong>
                </span>
                <span className="num">{egp(r.net)}</span>
              </Link>
            ))}
          </div>
        ) : (
          <Empty>لسه مفيش. بتظهر هنا أول ما الإدارة تقفل مرتبات الشهر.</Empty>
        )}
      </Card>
      {mine.length ? (
        <Card title="السلف">
          <ul className="hx-lines">
            {mine.map((l) => {
              // Months still open are not mine to see yet.
              const paid = loanPaid(l, shown);
              return (
                <li key={l.id}>
                  <span>
                    {egp(l.amount)} على {l.installments} قسط من {monthLabel(l.startMonth)}
                  </span>
                  <span className="p-meta">فاضل {egp(l.amount - paid)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
