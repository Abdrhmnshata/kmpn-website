import { notFound } from "next/navigation";
import { Facts, LeaveStatus, firstName } from "@/components/hr/HrParts";
import { WithdrawForm } from "@/components/hr/LeaveRequest";
import { requireEmployee } from "@/lib/hr/me";
import { leaveLog, listLeaves } from "@/lib/hr/store";
import { balanceOf } from "@/lib/hr/balance";
import { waitsFor } from "@/lib/hr/team";
import { LEAVE_TYPE, dayRange, dayTime, daysLabel } from "@/lib/hr/labels";

type Step = { title: string; note?: string; state: "done" | "now" | "next" | "bad" };

/** One of my requests: where it is, and what it does to my balance. */
export default async function MyRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, me] = await Promise.all([params, requireEmployee()]);
  const leaves = await listLeaves();
  const l = leaves.find((x) => x.id === id && x.employeeId === me.person.id);
  if (!l) notFound();

  const log = await leaveLog(l.id);
  const manager = waitsFor(l, me.people);
  const b = balanceOf(me.person, leaves, l.start);
  const fromAnnual = l.type === "Annual" || l.type === "Emergency";

  const steps: Step[] = log.map((r) => ({
    state: r.action === "leave.rejected" || r.action === "leave.cancelled" ? "bad" : "done",
    note: dayTime(r.at),
    title:
      {
        "leave.requested": "الطلب اتبعت",
        "leave.recorded": `${r.actor_name} سجّل الإجازة`,
        "leave.forwarded": `${r.actor_name} وافق`,
        "leave.approved": `${r.actor_name} وافق`,
        "leave.rejected": `${r.actor_name} رفض الطلب`,
        "leave.cancelled": "الإجازة اتلغت",
      }[r.action] ?? r.action,
  }));
  if (l.status === "Pending") {
    if (manager) steps.push({ state: "now", title: `${manager.name} بيراجع`, note: l.type === "Unpaid" ? "مديرك المباشر، وبعده المدير العام" : "مديرك المباشر، وردّه نهائي" });
    else steps.push({ state: "now", title: "المدير العام بيراجع" });
    if (fromAnnual) steps.push({ state: "next", title: "الرصيد يتخصم لوحده", note: "بعد الموافقة على طول" });
  }

  return (
    <>
      <header className="p-head e-req-head">
        <LeaveStatus leave={l} waiting={firstName(manager?.name ?? "الإدارة")} />
        <h1>{dayRange(l.start, l.end)}</h1>
        <p>
          {LEAVE_TYPE[l.type]}، {daysLabel(l.days)} شغل
        </p>
      </header>
      <div className="e-cols">
        {steps.length ? (
          <section className="card p-card">
            <h2 className="e-h2">الطلب فين دلوقتي</h2>
            <ol className="e-steps">
              {steps.map((s, i) => (
                <li key={i} className={`e-step e-step-${s.state}`}>
                  <strong>{s.title}</strong>
                  {s.note ? <span className="p-meta">{s.note}</span> : null}
                </li>
              ))}
            </ol>
          </section>
        ) : null}
        <section className="card p-card">
          <Facts
            rows={[
              ...(fromAnnual && b.left !== null
                ? ([["الرصيد دلوقتي", daysLabel(b.left)]] as [string, React.ReactNode][])
                : []),
              ...(fromAnnual && b.left !== null && l.status === "Pending"
                ? ([["بعد الموافقة", daysLabel(b.left - l.days)]] as [string, React.ReactNode][])
                : []),
              ["ملاحظتك", l.reason || "—"],
              ...(l.reply ? ([["الرد عليك", l.reply]] as [string, React.ReactNode][]) : []),
            ]}
          />
          {l.status === "Pending" ? <WithdrawForm id={l.id} /> : null}
        </section>
      </div>
    </>
  );
}
