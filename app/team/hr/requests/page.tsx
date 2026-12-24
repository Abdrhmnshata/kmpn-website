import Link from "next/link";
import { Empty, PageHead } from "@/components/portal/Bits";
import { LeaveLine, firstName } from "@/components/hr/HrParts";
import { requireEmployee } from "@/lib/hr/me";
import { listLeaves } from "@/lib/hr/store";
import { waitsFor } from "@/lib/hr/team";
import { Act } from "@/components/hr/Act";
import { RequestLine } from "@/components/hr/MoreParts";
import { withdrawRequest } from "@/app/team/hr/more-actions";
import { listRequests, moreReady, orEmpty } from "@/lib/hr/more";

export default async function MyRequestsPage() {
  const me = await requireEmployee();
  const mine = (await listLeaves())
    .filter((l) => l.employeeId === me.person.id)
    .sort((a, b) => b.start.localeCompare(a.start));
  const years = [...new Set(mine.map((l) => l.start.slice(0, 4)))];
  const other = (await orEmpty(listRequests)).filter((r) => r.employeeId === me.person.id);
  const more = await moreReady();
  return (
    <>
      <PageHead title="طلباتي" />
      <Link href="/team/hr/new" className="btn-primary e-cta e-cta-auto">
        + اطلب إجازة
      </Link>
      {more ? (
        <Link href="/team/hr/ask" className="p-link">
          طلب تاني: إذن، تصحيح حضور، أوفرتايم، مصاريف، سلفة أو خطاب ←
        </Link>
      ) : null}
      {other.length ? (
        <section className="card p-card">
          <h2 className="e-h2">طلبات غير الإجازات</h2>
          <div className="e-lines">
            {other.map((r) => (
              <RequestLine key={r.id} r={r} waiting={firstName(waitsFor(r, me.people)?.name ?? "الإدارة")}>
                {r.status === "Pending" ? (
                  <Act action={withdrawRequest} hidden={{ id: r.id }} className="h-answer" buttons={[{ label: "اسحبه", outline: true }]}>
                    <span className="p-meta">مستني {firstName(waitsFor(r, me.people)?.name ?? "الإدارة")}</span>
                  </Act>
                ) : undefined}
              </RequestLine>
            ))}
          </div>
        </section>
      ) : null}
      {mine.length ? (
        years.map((y) => (
          <section key={y} className="card p-card">
            <h2 className="e-h2 num">{y}</h2>
            <div className="e-lines">
              {mine
                .filter((l) => l.start.startsWith(y))
                .map((l) => (
                  <LeaveLine key={l.id} leave={l} href={`/team/hr/requests/${l.id}`} waiting={firstName(waitsFor(l, me.people)?.name ?? "الإدارة")} />
                ))}
            </div>
          </section>
        ))
      ) : (
        <Empty>لسه ما طلبتش إجازات.</Empty>
      )}
    </>
  );
}
