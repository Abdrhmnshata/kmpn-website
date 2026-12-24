import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/hr/Act";
import { LetterSheet } from "@/components/hr/MoreParts";
import { requireAdmin } from "@/lib/admin/auth";
import { currentRules, listLetters, moreReady } from "@/lib/hr/more";

export const dynamic = "force-dynamic";

export default async function HrLetterPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  if (!(await moreReady())) notFound();
  const [{ id }, letters, rules] = await Promise.all([params, listLetters(), currentRules()]);
  const letter = letters.find((l) => l.id === id);
  if (!letter) notFound();
  return (
    <>
      <div className="hx-tools">
        <PrintButton />
        <Link href="/admin/hr/letters" className="p-link">
          كل الخطابات ←
        </Link>
      </div>
      <LetterSheet letter={letter} rules={rules} />
    </>
  );
}
