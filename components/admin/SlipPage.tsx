import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/hr/Act";
import { PaySlip } from "@/components/hr/MoreParts";
import { currentRules, moreReady } from "@/lib/hr/more";
import { DEFAULT_RULES } from "@/lib/hr/rules";
import { listPayroll, listPeople } from "@/lib/hr/store";

/** Anyone's payslip, for the director and the accountant. The page that shows it checks who is asking first. */
export async function SlipPage({ id, base }: { id: string; base: string }) {
  const [rows, people, ready] = await Promise.all([listPayroll(), listPeople(), moreReady()]);
  const row = rows.find((r) => r.id === id);
  if (!row) notFound();
  return (
    <>
      <div className="hx-tools">
        <PrintButton />
        <Link href={`${base}?month=${row.month}`} className="p-link">
          مرتبات الشهر ←
        </Link>
      </div>
      <PaySlip row={row} person={people.find((p) => p.id === row.employeeId) ?? null} rules={ready ? await currentRules() : DEFAULT_RULES} />
    </>
  );
}
