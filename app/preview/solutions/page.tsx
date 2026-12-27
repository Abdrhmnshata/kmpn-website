import { redirect } from "next/navigation";
import { TABS } from "@/lib/solutions/registry";

export default function SolutionsPreview() {
  redirect(`/preview/solutions/${TABS[0].path}`);
}
