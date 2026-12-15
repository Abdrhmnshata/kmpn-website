import { ActivityAccountPage } from "@/components/admin/Activity";
import { requireAdmin } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "زيارات العميل · لوحة المدير" };

export default async function AdminActivityAccount({ params }: { params: Promise<{ user: string }> }) {
  await requireAdmin();
  const { user } = await params;
  return <ActivityAccountPage base="/admin/activity" userId={user} withUnlinked />;
}
