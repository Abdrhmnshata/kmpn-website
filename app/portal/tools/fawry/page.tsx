import { notFound } from "next/navigation";
import { PageHead } from "@/components/portal/Bits";
import { FawryBoard } from "@/components/fawry/FawryBoard";
import { fawryAccounts, loadFawry } from "@/lib/fawry/data";
import { FAWRY } from "@/lib/solutions/registry";
import { mayOpen } from "@/lib/solutions/shares";
import { clientCodeStatus } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "أكواد فوري · بوابة العملاء" };

/** The client's own Fawry dashboard: they see their codes and mark the ones they paid. */
export default async function ClientFawryPage({ searchParams }: { searchParams: Promise<{ month?: string; account?: string }> }) {
  const { month, account: slug } = await searchParams;
  const all = (await fawryAccounts()) ?? [];
  const allowed = await Promise.all(all.map((a) => mayOpen(FAWRY, a.customerId)));
  const mine = all.filter((_, i) => allowed[i]);
  const account = mine.find((a) => a.slug === slug) ?? mine[0];
  if (!account) notFound();
  return (
    <>
      <PageHead title="أكواد فوري" />
      <FawryBoard data={await loadFawry(account, month)} here="/portal/tools/fawry" actions={{ status: clientCodeStatus.bind(null, account.slug) }} />
    </>
  );
}
