import { currentClient, portalData, portalAccess, sectionOpen } from "@/lib/portal/session";
import { NotLinked } from "@/components/portal/Bits";
import { InvoicesView } from "@/components/portal/Views";
import { Closed } from "@/components/portal/Closed";

export const metadata = { title: "الفواتير · بوابة العملاء" };

export default async function InvoicesPage() {
  if (!(await sectionOpen("invoices"))) return <Closed title="الفواتير" page="invoices" access={await portalAccess()} />;
  const [client, data] = await Promise.all([currentClient(), portalData()]);
  return (
    <>
      {!data.linked ? <NotLinked verified={client.verified} unread={data.unread} /> : null}
      <InvoicesView data={data} />
    </>
  );
}
