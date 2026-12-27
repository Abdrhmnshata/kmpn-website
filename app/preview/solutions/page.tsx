import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SolutionsView } from "@/components/solutions/SolutionsView";
import { listSolutions } from "@/lib/solutions/registry";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "معاينة حلول كامبين", robots: { index: false } };

/** The team's page without sign-in, only under `next dev`: a production build answers 404. */
export default async function SolutionsPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <SolutionsView registry={await listSolutions()} base="/preview/solutions" banner={<p className="p-preview">معاينة على جهازك، مش على الموقع.</p>} />
  );
}
