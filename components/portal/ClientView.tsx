import { PortalShell } from "@/components/portal/PortalShell";
import { PORTAL_NAV, previewPath } from "@/lib/portal/nav";
import {
  DashboardView,
  InvoicesView,
  MeetingsView,
  meetingAnchor,
  ResourcesView,
  TicketsList,
  type Tab,
} from "@/components/portal/Views";
import { Closed } from "@/components/portal/Closed";
import { ContractsView } from "@/components/portal/V1Views";
import { Deliveries, deliveryView } from "@/components/portal/Deliveries";
import { NotLinked, PageHead } from "@/components/portal/Bits";
import { ProjectsView } from "@/components/portal/Projects";
import { MeetingNotes } from "@/components/portal/MeetingDetail";
import { getMeetingNotes, meetingOf, type PortalData } from "@/lib/portal/notion";
import { pageOpen } from "@/lib/portal/nav";
import { noticesAs } from "@/lib/portal/notices-data";
import { toolsLink, type ClientTool } from "@/lib/solutions/shares";

/**
 * One client's portal exactly as they see it, in the same shell, read-only
 * (no edit requests, no ticket form, no sign-out): the director's "view as
 * client" page and preview of one account (/admin/as), the team's /team pages
 * and the local preview. Only the team's
 * «تم الاستلام» on resources writes anything (`receive`). Pages are links under `base`
 * (?tab=…).
 */

const TABS = PORTAL_NAV.filter((t) => t.key !== "account");
type Key = "dashboard" | Tab;

export async function ClientView({
  data,
  base,
  tab: asked,
  view,
  sheet,
  type,
  range,
  report,
  meeting: meetingId,
  banner,
  receive,
  tools = [],
  tool,
  person,
  home,
}: {
  data: PortalData;
  base: string;
  /** The solutions this client has (lib/solutions/shares.ts): a link in the menu. */
  tools?: ClientTool[];
  /** The solution's page, when the tab is one: shown in place of the tab. */
  tool?: React.ReactNode;
  /** The client's KC id, for KMPN's team: «تم الاستلام» on resources the client sent. */
  receive?: string;
  /** One account instead of the whole client: greeted by its name, and told so while its address is not confirmed. */
  person?: { name: string; verified: boolean };
  /** Before the home's own content, or in place of it (`only`). */
  home?: { note: React.ReactNode; only?: boolean };
  /** The note above the page (who this is, the way back). */
  banner?: React.ReactNode;
  tab?: string;
  /** «التسليمات»'s tab: ads, content or library. */
  view?: string;
  sheet?: string;
  type?: string;
  range?: string;
  report?: string;
  /** «الاجتماعات»: the meeting opened (only one of this client's, signed off; else the list). */
  meeting?: string;
}) {
  // The ad reports moved into «التسليمات»: old ?tab=reports links land there.
  const rawTab = asked === "reports" ? "deliverables" : asked;
  const tab = (
    TABS.some((t) => t.key === rawTab) ? rawTab : "dashboard"
  ) as Key;
  const href = (t: Tab) => `${base}?tab=${t}`;
  const company = data.customers.map((c) => c.company).join("، ");
  const name = person?.name ?? company;
  const verified = person?.verified ?? true;
  const label = TABS.find((t) => t.key === tab)?.label ?? "";
  const closed = !pageOpen(tab, data.open);
  const deliveries = `${base}?tab=deliverables`;
  const delivery = deliveryView(view ?? (asked === "reports" ? "ads" : undefined));
  const meetings = href("meetings");
  const meeting = tab === "meetings" && !closed && meetingId ? meetingOf(data, meetingId) : null;
  const [notes, notices] = await Promise.all([meeting ? getMeetingNotes(meeting) : null, noticesAs(data, tools)]);

  return (
    <div className="page ps-page">
      <PortalShell
        open={data.open}
        withheld={data.withheld}
        admin={false}
        name={name}
        viewer
        base={base}
        tools={toolsLink(tools)}
        notices={notices}
        current={tool && asked ? previewPath(asked) : previewPath(tab, delivery)}
        banner={banner}
      >
        <div className="container portal portal-wide">
          <div key={tool ? asked : tab} className="portal-main p-enter">
            {tab === "dashboard" && !tool ? home?.note : null}
            {!data.linked && !tool && !closed && tab !== "dashboard" && tab !== "support" ? (
              <NotLinked verified={verified} unread={data.unread} support={href("support")} />
            ) : null}
            {tool ? (
              tool
            ) : closed ? (
              <Closed title={label} page={tab} access={data} />
            ) : tab === "dashboard" ? (
              home?.only ? null : (
                <DashboardView name={name} data={data} verified={verified} href={href} reportHref={`${deliveries}&view=content`} />
              )
            ) : tab === "projects" ? (
              <ProjectsView
                data={data}
                links={{
                  resources: href("resources"),
                  meetings,
                  meeting: (id) => `${meetings}&meeting=${id}#${meetingAnchor(id)}`,
                  delivery: (v) => `${deliveries}&view=${v}`,
                }}
              />
            ) : tab === "deliverables" ? (
              <Deliveries
                data={data}
                view={delivery}
                href={(v) => `${deliveries}&view=${v}`}
                sheet={sheet}
                sheetHref={(title) =>
                  `${deliveries}&view=ads&sheet=${encodeURIComponent(title)}`
                }
                type={type}
                typeHref={(t) =>
                  `${deliveries}&view=library${t ? `&type=${encodeURIComponent(t)}` : ""}`
                }
                range={range}
                rangeHref={(r) => `${deliveries}&view=content&range=${r}`}
                report={report}
                reportHref={(id) => `${deliveries}&view=ops&report=${id}`}
                canRequest={false}
                team
              />
            ) : tab === "contracts" ? (
              <ContractsView data={data} />
            ) : tab === "invoices" ? (
              <InvoicesView data={data} />
            ) : tab === "resources" ? (
              <ResourcesView data={data} receive={receive} />
            ) : tab === "meetings" ? (
              <MeetingsView
                data={data}
                href={(id) => (id ? `${meetings}&meeting=${id}` : meetings)}
                open={meeting && { id: meeting.id, body: <MeetingNotes notes={notes} /> }}
              />
            ) : (
              <>
                <PageHead title="الدعم الفني" />
                <TicketsList tickets={data.tickets} />
              </>
            )}
          </div>
        </div>
      </PortalShell>
    </div>
  );
}
