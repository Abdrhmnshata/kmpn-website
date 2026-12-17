import { currentClient, portalData, portalAccess, sectionOpen } from "@/lib/portal/session";
import { NotLinked } from "@/components/portal/Bits";
import { ResourcesView } from "@/components/portal/Views";

import { Closed } from "@/components/portal/Closed";

export const metadata = { title: "الموارد المطلوبة · بوابة العملاء" };

export default async function ResourcesPage() {
  if (!(await sectionOpen("resources"))) return <Closed title="الموارد المطلوبة" page="resources" access={await portalAccess()} />;
  const [client, data] = await Promise.all([currentClient(), portalData()]);
  return (
    <>
      {!data.linked ? <NotLinked verified={client.verified} unread={data.unread} /> : null}
      <ResourcesView data={data} canUpload={client.verified && data.linked} canComment={client.verified && data.linked} />
    </>
  );
}
