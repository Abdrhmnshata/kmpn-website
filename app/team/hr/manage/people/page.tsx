import Link from "next/link";
import { PageHead } from "@/components/portal/Bits";
import { Face } from "@/components/hr/HrParts";
import { requireManager } from "@/lib/hr/me";
import { listLeaves } from "@/lib/hr/store";
import { balanceOf } from "@/lib/hr/balance";
import { departmentLabel } from "@/lib/hr/labels";
import { today } from "@/lib/hr/types";

export default async function MyTeamPage() {
  const me = await requireManager();
  const leaves = await listLeaves();
  const now = today();
  return (
    <>
      <PageHead title="فريقي" />
      <section className="card p-card">
        <div className="e-lines">
          {me.reports.map((p) => {
            const b = balanceOf(p, leaves, now);
            return (
              <Link key={p.id} href={`/team/hr/manage/people/${p.id}`} className="e-line">
                <Face name={p.name} />
                <span className="e-line-main">
                  <strong>{p.name}</strong>
                  <span className="p-meta" dir="auto">
                    {p.position || departmentLabel(p.department)}
                  </span>
                </span>
                <span className="p-meta">
                  {b.left === null ? "مفيش سنوي" : <>فاضل <span className="num">{b.left}</span> من <span className="num">{b.allowance}</span></>}
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </>
  );
}
