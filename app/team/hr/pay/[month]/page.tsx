import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/hr/Act";
import { PaySlip } from "@/components/hr/MoreParts";
import { requireEmployee } from "@/lib/hr/me";
import { currentRules, listLocked, moreReady } from "@/lib/hr/more";
import { payrollOf } from "@/lib/hr/store";

export default async function MySlipPage({ params }: { params: Promise<{ month: string }> }) {
  const me = await requireEmployee();
  if (!(await moreReady())) notFound();
  const [{ month }, rows, locked, rules] = await Promise.all([params, payrollOf(me.person.id), listLocked(), currentRules()]);
  const row = rows.find((r) => r.month === month);
  if (!row || !locked.has(month)) notFound();
  return (
    <>
      <div className="hx-tools">
        <PrintButton />
        <Link href="/team/hr/pay" className="p-link">
          كل الشهور ←
        </Link>
      </div>
      <PaySlip row={row} person={me.person} rules={rules} />
    </>
  );
}
