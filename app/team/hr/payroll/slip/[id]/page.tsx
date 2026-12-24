import { SlipPage } from "@/components/admin/SlipPage";
import { requirePayroll } from "@/lib/hr/me";

export default async function TeamSlipPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePayroll();
  return <SlipPage id={(await params).id} base="/team/hr/payroll" />;
}
