import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/creative/ReportView";
import { CREATIVE } from "@/lib/solutions/registry";
import { requireSolution } from "@/lib/solutions/team";
import { loadReport, type ReportQuery } from "@/lib/creative/report";
import { StoreError, store } from "@/lib/creative/store";
import { clientChoices } from "@/lib/solutions/clients";
import { creativeDays, creativeSeries, saveGoals, syncNow } from "../actions";

export const dynamic = "force-dynamic";
/** The sync button's actions run under this page's limit. */
export const maxDuration = 60;
export const metadata: Metadata = { title: "Creative reporting · فريق كامبين" };

const HOME = "/team/solutions";

export default async function CreativeReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<ReportQuery>;
}) {
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  const me = await requireSolution(CREATIVE, `${HOME}/creative-reporting/${slug}`);
  const accounts = await store()
    .accounts()
    .catch((err) => {
      if (err instanceof StoreError && err.reason === "setup") return [];
      throw err;
    });
  const account = accounts.find((a) => a.slug === slug);
  if (!account) notFound();
  const report = await loadReport(account, q, { team: true });

  return (
    <ReportView
      account={account}
      others={accounts.filter((a) => a.slug !== slug)}
      report={report}
      home={HOME}
      videoBase="/api/solutions/creative-video/"
      actions={{
        sync: syncNow.bind(null, slug),
        goals: me.admin ? { save: saveGoals.bind(null, slug), clients: await clientChoices() } : undefined,
        loadDays: creativeDays.bind(null, slug, report?.range.from ?? "", report?.range.to ?? ""),
        loadSeries: creativeSeries.bind(null, slug, report?.range.from ?? "", report?.range.to ?? ""),
      }}
    />
  );
}
