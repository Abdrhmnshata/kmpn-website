import { ActivityPage } from "@/components/admin/Activity";
import { requireAdmin } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "سجل النشاط · لوحة المدير" };

export default async function AdminActivity({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  await requireAdmin();
  const { filter } = await searchParams;
  return (
    <ActivityPage
      base="/admin/activity"
      filter={filter}
      clientHref={(c) => `/admin/clients/${c.client.id}`}
      withUnlinked
    />
  );
}
