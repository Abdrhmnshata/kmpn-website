import { currentClient, portalData, portalAccess, sectionOpen } from "@/lib/portal/session";
import { NotLinked } from "@/components/portal/Bits";
import { Closed } from "@/components/portal/Closed";
import { ContractsView } from "@/components/portal/V1Views";

export const metadata = { title: "العقود · بوابة العملاء" };

export default async function ContractsPage() {
  if (!(await sectionOpen("contracts"))) return <Closed title="العقود" page="contracts" access={await portalAccess()} />;
  const [client, data] = await Promise.all([currentClient(), portalData()]);
  return (
    <>
      {!data.linked ? <NotLinked verified={client.verified} unread={data.unread} /> : null}
      <ContractsView data={data} />
    </>
  );
}
