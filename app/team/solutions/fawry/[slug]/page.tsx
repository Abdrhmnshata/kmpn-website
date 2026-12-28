import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FawryPage } from "@/components/fawry/FawryPage";
import { FAWRY } from "@/lib/solutions/registry";
import { requireSolution } from "@/lib/solutions/team";
import { fawryAccounts, loadCodes } from "@/lib/fawry/data";
import { codeStatus, countedBalance, newCode, removeCode, safeBalance } from "../actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata: Metadata = { title: "أكواد فوري · فريق كامبين" };

export default async function FawryAccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const [{ slug }, { month }] = await Promise.all([params, searchParams]);
  const here = `/team/solutions/fawry/${slug}`;
  await requireSolution(FAWRY, here);
  const account = (await fawryAccounts())?.find((a) => a.slug === slug);
  if (!account) notFound();
  return (
    <FawryPage
      account={account}
      data={await loadCodes(account, month)}
      here={here}
      setSafe={safeBalance.bind(null, slug)}
      setCounted={countedBalance.bind(null, slug)}
      actions={{
        add: newCode.bind(null, slug),
        status: codeStatus.bind(null, slug),
        remove: removeCode.bind(null, slug),
      }}
    />
  );
}
