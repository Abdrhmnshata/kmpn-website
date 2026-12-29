import { ActivityPage } from "@/components/admin/Activity";
import { requireClients } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "سجل النشاط · فريق كامبين" };

export default async function TeamActivity({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  await requireClients("/team/activity");
  const { filter } = await searchParams;
  return (
    <ActivityPage
      base="/team/activity"
      filter={filter}
      // The same clients /team opens (teamClients in lib/admin/data.ts).
      clientHref={(c) => (c.client.hasDashboard ? `/team/${c.client.id}` : null)}
      withUnlinked={false}
    />
  );
}
