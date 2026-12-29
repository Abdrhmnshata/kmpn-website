import Link from "next/link";
import { notFound } from "next/navigation";
import { TryAgain } from "@/components/portal/Bits";
import { ClientView } from "@/components/portal/ClientView";
import { requireClients } from "@/lib/admin/auth";
import { teamClients } from "@/lib/admin/data";
import { getPortalDataForCustomer } from "@/lib/portal/notion";

export const dynamic = "force-dynamic";

/**
 * One client's portal as the client sees it, for the account managers: read-only,
 * except the «تم الاستلام» button on resources the client sent.
 */
export default async function TeamClientView({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; view?: string; sheet?: string; type?: string; range?: string; report?: string; meeting?: string }>;
}) {
  const [{ id }, { tab, view, sheet, type, range, report, meeting }] = await Promise.all([params, searchParams]);
  await requireClients(`/team/${id}`);
  const same = (a: string) => a.replace(/-/g, "") === id.replace(/-/g, "");
  const clients = await teamClients().catch((err) => {
    console.error("[team] clients:", err instanceof Error ? err.message : err);
    return null;
  });
  if (!clients) return <TryAgain />;
  if (!clients.some((c) => same(c.id))) notFound();
  const data = await getPortalDataForCustomer(id);
  if (data.unread) return <TryAgain />;
  if (!data.linked) notFound();
  const company = data.customers[0]?.company ?? "";

  return (
    <ClientView
      data={data}
      base={`/team/${id}`}
      tab={tab}
      view={view}
      sheet={sheet}
      type={type}
      range={range}
      report={report}
      receive={id}
      meeting={meeting}
      banner={
        <div className="container">
          <p className="p-preview">
            إنت شايف البوابة زي ما <strong>{company}</strong> بيشوفها بالظبط (للقراءة بس).{" "}
            <Link href="/team" prefetch={false} className="p-link">
              كل العملاء
            </Link>
          </p>
        </div>
      }
    />
  );
}
