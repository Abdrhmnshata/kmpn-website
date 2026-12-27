import { notFound } from "next/navigation";
import { PageHead } from "@/components/portal/Bits";
import { ClientBalance } from "@/components/fawry/ClientBalance";
import { ClientCodes } from "@/components/fawry/ClientCodes";
import { fawryAccounts, loadCodes } from "@/lib/fawry/data";
import { currentClient } from "@/lib/portal/session";
import { FAWRY } from "@/lib/solutions/registry";
import { mayOpen } from "@/lib/solutions/shares";
import { clientCodeStatus } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "شحن الإعلانات · بوابة العملاء" };

/** The client's own Fawry codes: copy one, pay it, mark it paid. */
export default async function ClientFawryPage({ searchParams }: { searchParams: Promise<{ month?: string; account?: string }> }) {
  const { month, account: slug } = await searchParams;
  const all = (await fawryAccounts()) ?? [];
  const allowed = await Promise.all(all.map((a) => mayOpen(FAWRY, a.customerId)));
  const mine = all.filter((_, i) => allowed[i]);
  const account = mine.find((a) => a.slug === slug) ?? mine[0];
  if (!account) notFound();
  const { email } = await currentClient();
  return (
    <>
      <PageHead title="شحن الإعلانات" lead="انسخ الكود، ادفعه عن طريق فوري، ثم اضغط «تم الدفع»." />
      <ClientBalance account={account} />
      <ClientCodes data={await loadCodes(account, month, email)} here={`/portal/tools/fawry?account=${account.slug}`} setStatus={clientCodeStatus.bind(null, account.slug)} />
    </>
  );
}
