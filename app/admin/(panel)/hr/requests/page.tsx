import Link from "next/link";
import { Empty } from "@/components/portal/Bits";
import { Act } from "@/components/hr/Act";
import { Card, NeedsMore } from "@/components/hr/Fields";
import { RequestLine } from "@/components/hr/MoreParts";
import { answerRequestAsDirector } from "@/app/admin/hr-more-actions";
import { requireAdmin } from "@/lib/admin/auth";
import { isCurrent } from "@/lib/hr/data";
import { egp } from "@/lib/hr/labels";
import { listRequests, moreReady } from "@/lib/hr/more";
import { listTeam } from "@/lib/hr/store";
import { waitsFor } from "@/lib/hr/team";

export const dynamic = "force-dynamic";
export const metadata = { title: "الطلبات · الموارد البشرية" };

/** Every request that is not a leave: corrections, permissions, overtime, expenses, loans, letters. */
export default async function HrRequestsPage() {
  await requireAdmin();
  if (!(await moreReady())) return <NeedsMore />;
  const [requests, team] = await Promise.all([listRequests(), listTeam()]);
  const people = team.filter(isCurrent);
  const name = (id: string) => team.find((e) => e.id === id)?.name ?? "—";
  const pending = requests.filter((r) => r.status === "Pending");
  const mine = pending.filter((r) => !waitsFor(r, people));
  const others = pending.filter((r) => waitsFor(r, people));
  const past = requests.filter((r) => r.status !== "Pending").slice(0, 60);

  /** What a loan would take from each month's pay, when it is more than a tenth of it. */
  const heavy = (id: string, data: Record<string, unknown>) => {
    const salary = team.find((e) => e.id === id)?.salary ?? 0;
    const each = Number(data.amount) / Number(data.installments);
    return salary && each > salary / 10
      ? `القسط ${egp(each)}، يعني ${Math.round((each / salary) * 100)}% من المرتب. قانون العمل بيحط حد 10% لقسط السلفة.`
      : null;
  };

  return (
    <>
      <Card title={mine.length ? `مستنية ردّك (${mine.length})` : "مستنية ردّك"} note="الإجازات ليها صفحتها">
        {mine.length ? (
          <div className="e-lines">
            {mine.map((r) => (
              <RequestLine key={r.id} r={r} name={name(r.employeeId)}>
                {r.kind === "letter" ? (
                  <div className="h-answer">
                    <Link href={`/admin/hr/letters?request=${r.id}`} className="btn-primary p-submit h-btn">
                      جهّز الخطاب
                    </Link>
                    <Act action={answerRequestAsDirector} hidden={{ id: r.id }} className="h-answer" buttons={[{ label: "ارفض", name: "answer", value: "no", outline: true }]} />
                  </div>
                ) : (
                  <Act
                    action={answerRequestAsDirector}
                    hidden={{ id: r.id }}
                    className="h-answer"
                    buttons={[
                      { label: "وافق", name: "answer", value: "yes" },
                      { label: "ارفض", name: "answer", value: "no", outline: true },
                    ]}
                  >
                    {r.kind === "loan" && heavy(r.employeeId, r.data) ? <p className="e-warn">{heavy(r.employeeId, r.data)}</p> : null}
                    <input name="reply" className="field a-email" placeholder="ملاحظة (اختياري)" aria-label="ملاحظة" dir="auto" />
                  </Act>
                )}
              </RequestLine>
            ))}
          </div>
        ) : (
          <Empty>مفيش طلبات مستنياك.</Empty>
        )}
      </Card>
      {others.length ? (
        <Card title="عند المديرين">
          <div className="e-lines">
            {others.map((r) => (
              <RequestLine key={r.id} r={r} name={name(r.employeeId)} waiting={waitsFor(r, people)?.name} />
            ))}
          </div>
        </Card>
      ) : null}
      {past.length ? (
        <Card title="اللي فات">
          <div className="e-lines">
            {past.map((r) => (
              <RequestLine key={r.id} r={r} name={name(r.employeeId)} />
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}
