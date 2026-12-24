import Link from "next/link";
import { Empty, PageHead } from "@/components/portal/Bits";
import { LeaveLine, firstName } from "@/components/hr/HrParts";
import { requireEmployee } from "@/lib/hr/me";
import { listLeaves } from "@/lib/hr/store";
import { waitsFor } from "@/lib/hr/team";

export default async function MyRequestsPage() {
  const me = await requireEmployee();
  const mine = (await listLeaves())
    .filter((l) => l.employeeId === me.person.id)
    .sort((a, b) => b.start.localeCompare(a.start));
  const years = [...new Set(mine.map((l) => l.start.slice(0, 4)))];
  return (
    <>
      <PageHead title="طلباتي" />
      <Link href="/team/hr/new" className="btn-primary e-cta e-cta-auto">
        + اطلب إجازة
      </Link>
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
