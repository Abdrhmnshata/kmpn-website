import { notFound } from "next/navigation";
import { Empty } from "@/components/portal/Bits";
import { BalanceCard, Face, Facts, LeaveLine, firstName } from "@/components/hr/HrParts";
import { requireManager } from "@/lib/hr/me";
import { listLeaves } from "@/lib/hr/store";
import { balanceOf } from "@/lib/hr/balance";
import { waitsFor } from "@/lib/hr/team";
import { contractLabel, departmentLabel, shortDate } from "@/lib/hr/labels";
import { today } from "@/lib/hr/types";

/** One direct report. Pay is not shown, and not read either. */
export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, me] = await Promise.all([params, requireManager()]);
  const p = me.reports.find((x) => x.id === id);
  if (!p) notFound();
  const leaves = await listLeaves();
  const theirs = leaves.filter((l) => l.employeeId === p.id).sort((a, b) => b.start.localeCompare(a.start));
  return (
    <>
      <header className="e-who">
        <Face name={p.name} big />
        <div className="p-head">
          <h1>{p.name}</h1>
          <p>{[p.position, p.department && `قسم ${departmentLabel(p.department)}`].filter(Boolean).join("، ")}</p>
        </div>
      </header>
      <div className="e-cols">
        <BalanceCard b={balanceOf(p, leaves, today())} />
        <section className="card p-card">
          <h2 className="e-h2">الشغل</h2>
          <Facts
            rows={[
              ["التعاقد", contractLabel(p.contract)],
              ["معانا من", p.start ? `${shortDate(p.start)} ${p.start.slice(0, 4)}` : "—"],
              ["الموبايل", <span key="p" dir="ltr">{p.phone || "—"}</span>],
            ]}
          />
        </section>
      </div>
      <section className="card p-card">
        <h2 className="e-h2">سجل الإجازات</h2>
        {theirs.length ? (
          <div className="e-lines">
            {theirs.map((l) => (
              <LeaveLine key={l.id} leave={l} href={`/team/hr/manage/requests/${l.id}`} waiting={waitsFor(l, me.people)?.id === me.person.id ? "ردّك" : firstName(waitsFor(l, me.people)?.name ?? "الإدارة")} />
            ))}
          </div>
        ) : (
          <Empty>مفيش إجازات متسجّلة.</Empty>
        )}
      </section>
      <p className="p-meta">المرتب بيشوفه المدير العام والحسابات بس.</p>
    </>
  );
}
