import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { Flash } from "@/components/hr/Flash";
import { HrNav } from "@/components/hr/HrNav";
import { requireEmployee } from "@/lib/hr/me";
import { listLeaves } from "@/lib/hr/store";
import { waitsFor } from "@/lib/hr/team";
import { isTracked } from "@/lib/hr/attendance";
import { currentRules, listDetails, listRequests, moreReady } from "@/lib/hr/more";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "الموارد البشرية · فريق كامبين", robots: { index: false, follow: false } };

/**
 * The team's own HR pages: each person sees their own leaves, and a manager
 * their direct reports'. Every page here checks again who is asking
 * (lib/hr/me.ts); the only pay read is one's own on /team/hr/pay, and everyone's on /team/hr/payroll.
 */
export default async function TeamHrLayout({ children }: { children: React.ReactNode }) {
  const me = await requireEmployee();
  const more = await moreReady();
  const [rules, details, requests] = more ? await Promise.all([currentRules(), listDetails(), me.reports.length ? listRequests() : []]) : [null, null, []];
  const clocks = Boolean(rules && rules.clock.method !== "off" && isTracked(me.person, details?.get(me.person.id)?.clocks));
  const leavesWaiting = me.reports.length
    ? (await listLeaves()).filter((l) => l.status === "Pending" && waitsFor(l, me.people)?.id === me.person.id).length
    : 0;
  const waiting = leavesWaiting + requests.filter((r) => r.status === "Pending" && waitsFor(r, me.people)?.id === me.person.id).length;
  return (
    <div className="page">
      <Header ctaHref="/contact" />
      <main className="container portal e-shell">
        <HrNav manager={me.reports.length > 0} accountant={me.person.accountant} waiting={waiting} more={more} clocks={clocks} />
        <div className="portal-main">{children}</div>
      </main>
      <Flash />
    </div>
  );
}
