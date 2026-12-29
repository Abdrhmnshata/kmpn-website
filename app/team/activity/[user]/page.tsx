import { ActivityAccountPage } from "@/components/admin/Activity";
import { requireClients } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "زيارات العميل · فريق كامبين" };

export default async function TeamActivityAccount({ params }: { params: Promise<{ user: string }> }) {
  const { user } = await params;
  await requireClients(`/team/activity/${user}`);
  return <ActivityAccountPage base="/team/activity" userId={user} withUnlinked={false} />;
}
