import { ActivityAccountPage } from "@/components/admin/Activity";
import { requireTeam } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "زيارات العميل · فريق كامبين" };

export default async function TeamActivityAccount({ params }: { params: Promise<{ user: string }> }) {
  const { user } = await params;
  await requireTeam(`/team/activity/${user}`);
  return <ActivityAccountPage base="/team/activity" userId={user} withUnlinked={false} />;
}
