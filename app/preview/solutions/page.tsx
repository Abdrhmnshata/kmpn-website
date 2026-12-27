import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SolutionsView } from "@/components/solutions/SolutionsView";
import { clientHref, listSolutions } from "@/lib/solutions/registry";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "معاينة حلول كامبين", robots: { index: false } };

const noShare = async () => {
  "use server";
  return { error: "معاينة: مفيش حاجة بتتحفظ." };
};

/** The team's page without sign-in, only under `next dev`: a production build answers 404. */
export default async function SolutionsPreview({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const registry = await listSolutions();
  // ?as=director: the sharing control with made-up clients; it saves nothing.
  const possible = registry.solutions.filter((s) => clientHref(s)).map((s) => s.id);
  const sharing =
    (await searchParams).as === "director"
      ? {
          action: noShare,
          clients: ["أ", "ب", "ج", "د"].map((n, i) => ({ id: String(i), name: `عميل تجريبي ${n}` })),
          shared: possible[0] ? { [possible[0]]: ["0"] } : {},
          possible,
        }
      : undefined;
  return (
    <SolutionsView registry={registry} base="/preview/solutions" sharing={sharing} banner={<p className="p-preview">معاينة على جهازك، مش على الموقع.</p>} />
  );
}
