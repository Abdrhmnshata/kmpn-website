import { currentClient, portalData, portalAccess, sectionOpen } from "@/lib/portal/session";
import { NotLinked } from "@/components/portal/Bits";
import { MeetingsView } from "@/components/portal/Views";

import { Closed } from "@/components/portal/Closed";

export const metadata = { title: "الاجتماعات · بوابة العملاء" };

export default async function MeetingsPage() {
  if (!(await sectionOpen("meetings"))) return <Closed title="الاجتماعات" page="meetings" access={await portalAccess()} />;
  const [client, data] = await Promise.all([currentClient(), portalData()]);
  return (
    <>
      {!data.linked ? <NotLinked verified={client.verified} unread={data.unread} /> : null}
      <MeetingsView data={data} href={(id) => `/portal/meetings/${id}`} canComment={client.verified && data.linked} />
    </>
  );
}
