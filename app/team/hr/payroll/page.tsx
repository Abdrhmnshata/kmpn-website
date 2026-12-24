import { PageHead } from "@/components/portal/Bits";
import { PayrollMonth } from "@/components/admin/PayrollMonth";
import { requirePayroll } from "@/lib/hr/me";

/** The accountant's payroll page: only for whoever the director marked. */
export default async function TeamPayrollPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requirePayroll();
  const { month } = await searchParams;
  return (
    <>
      <PageHead title="المرتبات" />
      <PayrollMonth base="/team/hr/payroll" month={month} />
    </>
  );
}
