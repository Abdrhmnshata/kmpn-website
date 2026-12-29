import Link from "next/link";
import { notFound } from "next/navigation";
import { TryAgain } from "@/components/portal/Bits";
import { ClientView } from "@/components/portal/ClientView";
import { requireAdmin } from "@/lib/admin/auth";
import { adminSnapshot } from "@/lib/admin/data";
import { ToolAsClient } from "@/components/solutions/ToolAsClient";
import { getPortalDataForCustomer } from "@/lib/portal/notion";
import { onlyTools } from "@/lib/portal/nav";
import { toolsAs, toolsLink } from "@/lib/solutions/shares";

export const dynamic = "force-dynamic";
export const metadata = { title: "عرض كموظف · لوحة المدير" };

/** The director sees one client's portal as one of its accounts does, with only what that account was given. */
export default async function ViewAsAccount({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; account: string }>;
  searchParams: Promise<{ tab?: string; view?: string; sheet?: string; type?: string; range?: string; report?: string; meeting?: string; month?: string }>;
}) {
  await requireAdmin();
  const [{ id, account: accountId }, search, { signups }] = await Promise.all([
    params,
    searchParams,
    adminSnapshot({ tickets: false }),
  ]);
  if (!signups) return <TryAgain />;
  const account = signups.find((s) => s.id === accountId);
  if (!account) notFound();
  const data = await getPortalDataForCustomer(id, account.email);
  if (data.unread) return <TryAgain />;
  if (!data.linked) notFound();
  const tools = await toolsAs(data.customers, accountId);
  // Without sections its home is the solution (app/portal/page.tsx).
  const tab = search.tab ?? onlyTools(data.open, toolsLink(tools))?.replace("/portal/", "");
  const { month, ...view } = { ...search, tab };

  return (
    <ClientView
      data={data}
      base={`/admin/view/${id}/${accountId}`}
      tools={tools}
      tool={tab?.startsWith("tools") && tools.length ? <ToolAsClient tools={tools} base={`/admin/view/${id}/${accountId}`} tab={tab} month={month} customerId={id} /> : undefined}
      {...view}
      banner={
        <div className="container">
          <p className="p-preview">
            إنت شايف بوابة {data.customers[0]?.company} زي ما <strong>{account.name || account.email}</strong> بيشوفها
            (للقراءة بس).{" "}
            <Link href={`/admin/signups?open=${accountId}`} prefetch={false} className="p-link">
              رجوع لصلاحياته
            </Link>
          </p>
        </div>
      }
    />
  );
}
