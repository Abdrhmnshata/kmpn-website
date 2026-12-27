import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Empty, PageHead } from "@/components/portal/Bits";
import { FAWRY } from "@/lib/solutions/registry";
import { requireSolution } from "@/lib/solutions/team";
import { fawryAccounts } from "@/lib/fawry/data";
import "@/components/creative/creative.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "أكواد فوري · فريق كامبين" };

const PATH = "/team/solutions/fawry";

/** The accounts topped up with Fawry codes; straight to it when there is only one. */
export default async function FawryAccountsPage() {
  await requireSolution(FAWRY, PATH);
  const accounts = await fawryAccounts();
  if (accounts?.length === 1) redirect(`${PATH}/${accounts[0].slug}`);
  return (
    <div className="cx">
        <PageHead title="أكواد فوري" lead="رصيد الحساب الإعلاني على ميتا، والأكواد اللي محتاجة تتدفع." />
        {accounts?.length ? (
          <ul className="cx-accounts">
            {accounts.map((a) => (
              <li key={a.id}>
                <Link href={`${PATH}/${a.slug}`} prefetch={false} className="card cx-account">
                  <h2>{a.name}</h2>
                </Link>
              </li>
            ))}
          </ul>
        ) : accounts ? (
          <Empty>لسه مفيش حسابات هنا.</Empty>
        ) : (
          <div className="p-banner">
            <strong>فاضل خطوة تجهيز.</strong> شغّل ملف <code dir="ltr">0006_shared_solutions.sql</code> في Supabase مرة واحدة.
          </div>
        )}
    </div>
  );
}
