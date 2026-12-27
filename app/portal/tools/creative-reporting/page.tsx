import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, PageHead } from "@/components/portal/Bits";
import { ReportBody } from "@/components/creative/ReportView";
import { forClient, loadReport, type ReportQuery } from "@/lib/creative/report";
import { store } from "@/lib/creative/store";
import { CREATIVE } from "@/lib/solutions/registry";
import { mayOpen } from "@/lib/solutions/shares";
import { clientCreativeDays } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "أداء المحتوى الإعلاني · بوابة العملاء" };

const HERE = "/portal/tools/creative-reporting";

/** The client's own creative report, read only, without KMPN's verdicts. */
export default async function ClientCreativePage({ searchParams }: { searchParams: Promise<ReportQuery & { account?: string }> }) {
  const q = await searchParams;
  const all = (await store().accounts()).filter((a) => a.active);
  const allowed = await Promise.all(all.map((a) => mayOpen(CREATIVE, a.customerId)));
  const mine = all.filter((_, i) => allowed[i]);
  const account = mine.find((a) => a.slug === q.account) ?? mine[0];
  if (!account) notFound();
  const report = await loadReport(account, q);
  return (
    <>
      <PageHead title="أداء المحتوى الإعلاني" />
      {mine.length > 1 ? (
        <nav className="work-chips" aria-label="الحساب">
          {mine.map((a) => (
            <Link key={a.id} href={`${HERE}?account=${a.slug}`} className="work-chip" aria-current={a.id === account.id ? "page" : undefined}>
              {a.name}
            </Link>
          ))}
        </nav>
      ) : null}
      {report ? (
        <div className="cx cx-inside-portal">
          <ReportBody
            account={account}
            report={forClient(report)}
            here={HERE}
            keep={mine.length > 1 ? { account: account.slug } : undefined}
            videoBase="/api/solutions/creative-video/"
            actions={{ loadDays: clientCreativeDays.bind(null, account.slug, report.range.from, report.range.to) }}
          />
        </div>
      ) : (
        <Empty>التقرير قيد التجهيز، وستظهر الأرقام هنا قريبًا.</Empty>
      )}
    </>
  );
}
