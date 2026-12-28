import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/creative/ReportView";
import { loadReport, type ReportQuery } from "@/lib/creative/report";
import { store } from "@/lib/creative/store";
import { previewDays, previewSeries } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "معاينة Creative reporting", robots: { index: false } };

/** Local preview (see ../../page.tsx): the report as the team sees it, without the buttons that write. */
export default async function CreativeReportPreview({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<ReportQuery>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  const accounts = await store().accounts();
  const account = accounts.find((a) => a.slug === slug);
  if (!account) notFound();
  const report = await loadReport(account, q, { team: true });
  return (
    <ReportView
      account={account}
      others={accounts.filter((a) => a.slug !== slug)}
      report={report}
      home="/preview/solutions"
      videoBase={null}
      actions={{
        loadDays: previewDays.bind(null, slug, report?.range.from ?? "", report?.range.to ?? ""),
        loadSeries: previewSeries.bind(null, slug, report?.range.from ?? "", report?.range.to ?? ""),
      }}
    />
  );
}
