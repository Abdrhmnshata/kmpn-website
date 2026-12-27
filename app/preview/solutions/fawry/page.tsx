import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FawryPage } from "@/components/fawry/FawryPage";
import { fawryAccounts, loadFawry } from "@/lib/fawry/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "معاينة أكواد فوري", robots: { index: false } };

const noWrite = async () => {
  "use server";
  return "failed" as const;
};
const noBase = async () => {
  "use server";
  return false;
};

/** Local preview (see ../page.tsx), from .data/fawry.json. Its buttons write nothing; ?as=client is what a client sees. */
export default async function FawryPreview({ searchParams }: { searchParams: Promise<{ month?: string; as?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { month, as } = await searchParams;
  const account = (await fawryAccounts())?.[0];
  if (!account) notFound();
  return (
    <FawryPage
      name={account.name}
      data={await loadFawry(account, month)}
      home="/preview/solutions"
      here="/preview/solutions/fawry"
      actions={as === "client" ? undefined : { status: noWrite, plan: noWrite, base: noBase }}
      banner={<p className="p-preview">معاينة على جهازك: الأكواد من الشيت، ورصيد ميتا وصرفها أرقام تجريبية.</p>}
    />
  );
}
