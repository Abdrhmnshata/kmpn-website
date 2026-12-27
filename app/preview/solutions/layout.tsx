import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SolutionsShell } from "@/components/solutions/SolutionsShell";
import { TABS } from "@/lib/solutions/registry";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "معاينة حلول كامبين", robots: { index: false } };

/** The team's tabs without sign-in, as the director sees them, only under `next dev`: a production build answers 404. */
export default function SolutionsPreviewLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  const home = "/preview/solutions";
  return (
    <SolutionsShell
      banner={<p className="p-preview">معاينة على جهازك، مش على الموقع. رصيد ميتا في «أكواد فوري» أرقام تجريبية.</p>}
      tabs={[...TABS.map((t) => ({ href: `${home}/${t.path}`, label: t.label })), { href: `${home}/manage`, label: "الإدارة", manage: true }]}
    >
      {children}
    </SolutionsShell>
  );
}
