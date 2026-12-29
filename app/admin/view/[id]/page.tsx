import Link from "next/link";
import { notFound } from "next/navigation";
import { TryAgain } from "@/components/portal/Bits";
import { ClientView } from "@/components/portal/ClientView";
import { ToolAsClient } from "@/components/solutions/ToolAsClient";
import { getPortalDataForCustomer } from "@/lib/portal/notion";
import { isAdminEmail, requireAdmin } from "@/lib/admin/auth";
import { adminSnapshot } from "@/lib/admin/data";
import { bare, toolsOfClient } from "@/lib/solutions/shares";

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
  await requireAdmin();
  const [{ id }, { tab, view, sheet, type, range, report, meeting, month }, { signups, clientsOf }] = await Promise.all([
    params,
    searchParams,
    adminSnapshot({ tickets: false }),
  ]);
  const data = await getPortalDataForCustomer(id);
  if (data.unread) return <TryAgain />;
  if (!data.linked) notFound();
  const people = (signups ?? [])
    .filter((s) => s.verified && !s.team && !isAdminEmail(s.email) && clientsOf(s.email).some((c) => bare(c.id) === bare(id)))
    .map((s) => ({ id: s.id, name: s.name || s.email }));
  const { tools, some } = await toolsOfClient(data.customers, people);
  const company = data.customers[0]?.company ?? "";

  return (
    <ClientView
      data={data}
      base={`/admin/view/${id}`}
      tools={tools}
      tool={tab?.startsWith("tools") && tools.length ? <ToolAsClient tools={tools} base={`/admin/view/${id}`} tab={tab} month={month} customerIds={[id]} /> : undefined}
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
            {some.map((s) => (
              <span key={s.label} className="p-preview-note">
                «{s.label}» ظاهرة هنا ليك، ومن عندهم بيشوفها {s.names.join(" و")} بس.
              </span>
            ))}
          </p>
        </div>
      }
    />
  );
}
