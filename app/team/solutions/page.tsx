import type { Metadata } from "next";
import { SolutionsView } from "@/components/solutions/SolutionsView";
import { requireTeam } from "@/lib/admin/auth";
import { listSolutions } from "@/lib/solutions/registry";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "حلول كامبين · فريق كامبين" };

/** «حلول كامبين»: for KMPN's team and the director; a client gets a 404. */
export default async function SolutionsPage() {
  await requireTeam("/team/solutions");
  return <SolutionsView registry={await listSolutions()} base="/team/solutions" />;
}
