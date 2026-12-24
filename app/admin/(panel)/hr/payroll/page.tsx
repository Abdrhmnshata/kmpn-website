import { PayrollMonth } from "@/components/admin/PayrollMonth";
import { requireAdmin } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "المرتبات · الموارد البشرية" };

export default async function HrPayrollPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireAdmin();
  const { month } = await searchParams;
  return <PayrollMonth base="/admin/hr/payroll" month={month} director />;
}
