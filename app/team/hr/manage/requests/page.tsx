import { Empty, PageHead } from "@/components/portal/Bits";
import { LeaveStatus, firstName } from "@/components/hr/HrParts";
import Link from "next/link";
import { requireManager } from "@/lib/hr/me";
import { listLeaves } from "@/lib/hr/store";
import { waitsFor } from "@/lib/hr/team";
import { TeamAsks } from "@/components/hr/TeamAsks";
import { LEAVE_TYPE, dayRange, daysLabel } from "@/lib/hr/labels";

/** Every request from my direct reports, the ones waiting for me first. */
export default async function TeamRequestsPage() {
  const me = await requireManager();
  const names = new Map(me.reports.map((p) => [p.id, p.name]));
  const all = (await listLeaves()).filter((l) => names.has(l.employeeId));
  const mine = all.filter((l) => l.status === "Pending" && waitsFor(l, me.people)?.id === me.person.id);
  const rest = all.filter((l) => !mine.includes(l)).slice(0, 100);
  const list = (rows: typeof all) => (
    <div className="e-lines">
      {rows.map((l) => (
        <Link key={l.id} href={`/team/hr/manage/requests/${l.id}`} className="e-line">
          <span className="e-line-main">
            <strong>{names.get(l.employeeId)}</strong>
            <span className="p-meta">
              {LEAVE_TYPE[l.type]}، {daysLabel(l.days)}، {dayRange(l.start, l.end)}
            </span>
          </span>
          <LeaveStatus leave={l} waiting={mine.includes(l) ? "ردّك" : firstName(waitsFor(l, me.people)?.name ?? "الإدارة")} />
        </Link>
      ))}
    </div>
  );
  return (
    <>
      <PageHead title="طلبات الفريق" />
      <section className="card p-card">
        <h2 className="e-h2">مستنية ردّك</h2>
        {mine.length ? list(mine) : <Empty>مفيش حاجة مستنياك.</Empty>}
      </section>
      <TeamAsks me={me} past />
      {rest.length ? (
        <section className="card p-card">
          <h2 className="e-h2">اللي فات</h2>
          {list(rest)}
        </section>
      ) : null}
    </>
  );
}
