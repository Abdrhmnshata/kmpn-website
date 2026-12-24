import { Empty } from "@/components/portal/Bits";
import { Act } from "@/components/hr/Act";
import { Card, Check, Fold, In, Num, Pick, Sure } from "@/components/hr/Fields";
import { addPayItem, calculateMonth, closeMonth, endLoan, giveLoan, stopPayItem } from "@/app/admin/hr-more-actions";
import { ITEM_KIND, egp, monthLabel } from "@/lib/hr/labels";
import { itemsIn, loanPaid, type Loan, type PayItem } from "@/lib/hr/pay";
import type { PayrollRow } from "@/lib/hr/types";

type Person = { id: string; name: string };

/** The buttons over a month: work it out from the system, and close it. */
export function MonthTools({ month, director, ready }: { month: string; director: boolean; ready: boolean }) {
  return (
    <div className="hx-tools">
      <Act action={calculateMonth} hidden={{ month }} className="h-answer" buttons={[{ label: "احسب من النظام", outline: true }]} />
      {director ? (
        <Sure label="اقفل الشهر">
          <Act action={closeMonth} hidden={{ month }} className="h-answer" buttons={[{ label: `اقفل ${monthLabel(month)} نهائي` }]}>
            <p className="p-meta">
              {ready ? "بعد القفل مفيش تعديل، وكل واحد بيشوف مفردات مرتبه. التصحيح بيتسجّل في الشهر الجاي." : "علّم كل السطور «نهائي» الأول."}
            </p>
          </Act>
        </Sure>
      ) : null}
    </div>
  );
}

/** The month's named items, and the running loans. */
export function PayExtras({
  month,
  locked,
  director,
  people,
  items,
  loans,
  payroll,
}: {
  month: string;
  locked: boolean;
  director: boolean;
  people: Person[];
  items: readonly PayItem[];
  loans: readonly Loan[];
  payroll: readonly PayrollRow[];
}) {
  const options = people.map((p) => [p.id, p.name] as const);
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? "—";
  const list = people.flatMap((p) => itemsIn(items, p.id, month));
  const running = loans.filter((l) => l.status === "Active");
  return (
    <>
      <Card title="بدلات ومكافآت وخصومات بسبب" note={monthLabel(month)}>
        {list.length ? (
          <div className="e-lines">
            {list.map((i) => (
              <div key={i.id} className="e-ask">
                <span className="e-line-main">
                  <strong>
                    {name(i.employeeId)}: {i.label}
                  </strong>
                  <span className="p-meta">
                    {ITEM_KIND[i.kind]}
                    {i.monthly ? ` كل شهر من ${monthLabel(i.month)}${i.until ? ` لحد ${monthLabel(i.until)}` : ""}` : ""}
                  </span>
                </span>
                <strong className="num">{egp(i.kind === "deduction" ? -i.amount : i.amount)}</strong>
                {locked ? null : (
                  <Sure label={i.monthly && i.month < month ? "وقّفه" : "شيله"}>
                    <Act action={stopPayItem} hidden={{ id: i.id, month }} className="h-answer" buttons={[{ label: i.monthly && i.month < month ? `وقّفه من ${monthLabel(month)}` : "شيله", outline: true }]} />
                  </Sure>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Empty>مفيش بنود في الشهر ده.</Empty>
        )}
        {locked ? null : (
          <Fold title="+ ضيف بند">
            <Act action={addPayItem} hidden={{ month }} buttons={[{ label: "ضيف" }]} reset>
              <div className="h-fields">
                <Pick label="الموظف" name="employee" options={options} empty="اختار…" defaultValue="" required />
                <Pick label="النوع" name="kind" options={Object.entries(ITEM_KIND).filter(([k]) => k !== "loan")} />
                <In label="السبب" name="label" required dir="auto" />
                <Num label="المبلغ" name="amount" required />
              </div>
              <Check name="monthly" label="يتكرر كل شهر" />
            </Act>
          </Fold>
        )}
      </Card>
      {running.length || director ? (
        <Card title="السلف" note="القسط بينزل لوحده لما تدوس «احسب من النظام»">
          {running.length ? (
            <div className="e-lines">
              {running.map((l) => {
                const paid = loanPaid(l, payroll);
                return (
                  <div key={l.id} className="e-ask">
                    <span className="e-line-main">
                      <strong>{name(l.employeeId)}</strong>
                      <span className="p-meta">
                        {egp(l.amount)} على {l.installments} قسط من {monthLabel(l.startMonth)} · اتخصم {egp(paid)} · فاضل {egp(l.amount - paid)}
                      </span>
                    </span>
                    {director ? (
                      <Sure label="اقفلها">
                        <Act action={endLoan} hidden={{ id: l.id }} className="h-answer" buttons={[{ label: "اقفل السلفة ومتخصمش تاني", outline: true }]} />
                      </Sure>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty>مفيش سلف شغّالة.</Empty>
          )}
          {director ? (
            <Fold title="+ سجّل سلفة">
              <Act action={giveLoan} buttons={[{ label: "سجّل السلفة" }]} reset>
                <div className="h-fields">
                  <Pick label="الموظف" name="employee" options={options} empty="اختار…" defaultValue="" required />
                  <Num label="المبلغ" name="amount" required />
                  <Num label="عدد الأقساط" name="installments" required />
                  <In label="أول شهر خصم" name="month" type="month" defaultValue={month} required />
                  <In label="السبب" name="reason" wide dir="auto" />
                </div>
                <p className="p-meta">قانون العمل بيحط حد 10% من الأجر لقسط السلفة، ومن غير فوايد.</p>
              </Act>
            </Fold>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}
