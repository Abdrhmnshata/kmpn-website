import { SlipPage } from "@/components/admin/SlipPage";
import { requireAdmin } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "مفردات مرتب · الموارد البشرية" };

export default async function HrSlipPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  return <SlipPage id={(await params).id} base="/admin/hr/payroll" />;
}
