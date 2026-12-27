import { redirect } from "next/navigation";
import { Empty } from "@/components/portal/Bits";
import { requireTeam } from "@/lib/admin/auth";
import { myTabs } from "@/lib/solutions/team";

/** Straight to the first solution this person has. */
export default async function SolutionsPage() {
  await requireTeam("/team/solutions");
  const [first] = await myTabs();
  if (first) redirect(`/team/solutions/${first.path}`);
  return <Empty>لسه مفيش حلول مفتوحة لحسابك. اطلب من المدير يفتحلك اللي محتاجه.</Empty>;
}
