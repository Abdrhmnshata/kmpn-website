import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { HrNav } from "@/components/hr/HrNav";
import { requireEmployee } from "@/lib/hr/me";
import { listLeaves } from "@/lib/hr/store";
import { waitsFor } from "@/lib/hr/team";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "الموارد البشرية · فريق كامبين", robots: { index: false, follow: false } };

/**
 * The team's own HR pages: each person sees their own leaves, and a manager
 * their direct reports'. Every page here checks again who is asking
 * (lib/hr/me.ts); none of them reads pay except /team/hr/payroll.
 */
export default async function TeamHrLayout({ children }: { children: React.ReactNode }) {
  const me = await requireEmployee();
  const waiting = me.reports.length
    ? (await listLeaves()).filter((l) => l.status === "Pending" && waitsFor(l, me.people)?.id === me.person.id).length
    : 0;
  return (
    <div className="page">
      <Header ctaHref="/contact" />
      <main className="container portal e-shell">
        <HrNav manager={me.reports.length > 0} accountant={me.person.accountant} waiting={waiting} />
        <div className="portal-main">{children}</div>
      </main>
    </div>
  );
}
