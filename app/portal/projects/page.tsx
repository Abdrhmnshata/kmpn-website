import { currentClient, portalAccess, portalData, sectionOpen } from "@/lib/portal/session";
import { NotLinked } from "@/components/portal/Bits";
import { Closed } from "@/components/portal/Closed";
import { PORTAL_PROJECT_LINKS, ProjectsView } from "@/components/portal/Projects";

export const metadata = { title: "المشاريع · بوابة العملاء" };

export default async function ProjectsPage() {
  if (!(await sectionOpen("projects"))) return <Closed title="المشاريع" page="projects" access={await portalAccess()} />;
  const [client, data] = await Promise.all([currentClient(), portalData()]);
  return (
    <>
      {!data.linked ? <NotLinked verified={client.verified} unread={data.unread} /> : null}
      <ProjectsView data={data} links={PORTAL_PROJECT_LINKS} canComment={client.verified && data.linked} />
    </>
  );
}
