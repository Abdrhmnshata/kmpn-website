import Link from "next/link";
import { notFound } from "next/navigation";
import { TryAgain } from "@/components/portal/Bits";
import { ClientView } from "@/components/portal/ClientView";
import { ToolAsClient } from "@/components/solutions/ToolAsClient";
import { getPortalDataForCustomer } from "@/lib/portal/notion";
import { toolsAs, toolsLink } from "@/lib/solutions/shares";

export const dynamic = "force-dynamic";
export const metadata = { title: "عرض كالعميل · لوحة المدير" };

/** The director sees one client's portal exactly as the client does, read-only. */
export default async function ViewAsClient({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; view?: string; sheet?: string; type?: string; range?: string; report?: string; meeting?: string; month?: string }>;
}) {
  const [{ id }, { tab, view, sheet, type, range, report, meeting, month }] = await Promise.all([params, searchParams]);
  const data = await getPortalDataForCustomer(id);
  if (data.unread) return <TryAgain />;
  if (!data.linked) notFound();
  const tools = await toolsAs(data.customers, null);
  const company = data.customers[0]?.company ?? "";

  return (
    <ClientView
      data={data}
      base={`/admin/view/${id}`}
      tools={toolsLink(tools)}
      tool={tab?.startsWith("tools") && tools.length ? <ToolAsClient tools={tools} base={`/admin/view/${id}`} tab={tab} month={month} customerId={id} /> : undefined}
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
            <Link href={`/admin/clients/${id}`} prefetch={false} className="p-link">
              رجوع لصفحة العميل
            </Link>
          </p>
        </div>
      }
    />
  );
}
