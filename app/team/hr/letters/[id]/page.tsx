import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/hr/Act";
import { LetterSheet } from "@/components/hr/MoreParts";
import { requireEmployee } from "@/lib/hr/me";
import { currentRules, listLetters, moreReady } from "@/lib/hr/more";

/** One of my own letters. */
export default async function MyLetterPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireEmployee();
  if (!(await moreReady())) notFound();
  const [{ id }, mine, rules] = await Promise.all([params, listLetters(me.person.id), currentRules()]);
  const letter = mine.find((l) => l.id === id && !l.voided);
  if (!letter) notFound();
  return (
    <>
      <div className="hx-tools">
        <PrintButton />
        <Link href="/team/hr/me" className="p-link">
          ملفي ←
        </Link>
      </div>
      <LetterSheet letter={letter} rules={rules} />
    </>
  );
}
