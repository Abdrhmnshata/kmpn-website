import Link from "next/link";
import { customerIdsFor, deliveryCustomerIds, getEditThreads, type Deliverable, type PortalData } from "@/lib/portal/notion";
import { PortalReport } from "@/components/report/PortalReport";
import { CreativeReport } from "@/components/report/CreativeReport";
import { listClientReports } from "@/lib/portal/client-reports";
import { deliveriesOf, listDeliveryComments } from "@/lib/portal/client-deliveries";
import { reportForCustomers } from "@/lib/reports/clients";
import { ReportFrame } from "./ReportFrame";
import { ClientDeliveries } from "./ClientDeliveries";
import { TabStrip } from "./TabStrip";
import { PageHead } from "./Bits";
import { GuidesView, isGuide } from "./Guides";
import { ComingSoon, DeliverablesView, SheetsView, isSheet } from "./V1Views";

/**
 * «التسليمات»: what KMPN hands over to the client, a tab per kind of
 * deliverable the client actually has. None is fixed:
 *
 *   تقارير الإعلانات          section "reports", when the client has a performance sheet:
 *     تقارير أداء الإعلانات         the live performance sheet (lib/reports)
 *     تقارير أداء المحتوى الإعلاني  how each creative performs (the creative-report artifact)
 *   تقارير التشغيل            section "reports": the team's operations reports, shown as is
 *                             (Notion "Portal - Reports")
 *   one tab per kind in lib/portal/client-deliveries.ts (a timeline, ready files, a
 *   landing page, a blog…), each deliverable with its comments
 *   الأدلة الإرشادية           section "deliverables": the rows of the type "Guidelines"
 *   الشيتات                   section "deliverables": the rows of the type "Sheets"
 *   مكتبة المحتوى الإعلاني     section "deliverables": the content library, when it has
 *                             pieces, and the client's other deliverables
 *
 * Shared by /portal/deliverables/* and the director's "view as client".
 */

/** "ads", "content", "ops", "guides", "sheets", "library", or a tab key of lib/portal/client-deliveries.ts. */
export type DeliveryView = string;

const REPORTS: { key: DeliveryView; label: string }[] = [
  { key: "ads", label: "تقارير أداء الإعلانات" },
  { key: "content", label: "تقارير أداء المحتوى الإعلاني" },
];

/** The view asked for in the address; which tab it lands on is settled by <Deliveries>. */
export function deliveryView(raw: string | undefined): DeliveryView | undefined {
  return raw && /^[a-z0-9-]{1,40}$/.test(raw) ? raw : undefined;
}

/**
 * Where each of the client's deliverables opens on this page (its tab) and
 * the title it has there: one shown as a deliverable of its own keeps that
 * title, any other its row's name.
 */
export function deliveryPlaces(data: PortalData) {
  const own = new Map(deliveriesOf(data).flatMap((d) => (d.page ? [[d.page, d] as const] : [])));
  return (d: Deliverable): { view: DeliveryView; title: string } => {
    const item = own.get(d.id);
    if (item) return { view: item.tab.key, title: item.title };
    return { view: isGuide(d) ? "guides" : isSheet(d) ? "sheets" : "library", title: d.name };
  };
}

function Tab({
  href,
  label,
  current,
  className,
}: {
  href: string;
  label: string;
  current: boolean;
  className: string;
}) {
  return (
    <Link href={href} className={className} aria-current={current ? "page" : undefined} scroll={false}>
      {label}
    </Link>
  );
}

export async function Deliveries({
  data,
  view: asked,
  href,
  sheet,
  sheetHref,
  type,
  typeHref,
  range,
  rangeHref,
  report,
  reportHref,
  canRequest,
}: {
  data: PortalData;
  /** The tab asked for; unknown or missing: the client's first tab. */
  view?: DeliveryView;
  href: (view: DeliveryView) => string;
  /** The report's sheet tab (a month, …) and the link to another one. */
  sheet?: string;
  sheetHref: (title: string) => string;
  /** The library's deliverable type filter and the link to another one. */
  type?: string;
  typeHref: (type: string | null) => string;
  /** The creative report's date range (7d, 14d, …) and the link to another one. */
  range?: string;
  rangeHref: (range: string) => string;
  /** The operations report shown (a "Portal - Reports" row id) and the link to another one. */
  report?: string;
  reportHref: (id: string) => string;
  canRequest: boolean;
}) {
  const reportsOpen = data.open.includes("reports");
  const libraryOpen = data.open.includes("deliverables");
  const customerIds = deliveryCustomerIds(data);
  const reportIds = customerIdsFor(data, "reports");

  // What this client has, kind by kind.
  const hasAds = reportsOpen && data.linked && reportForCustomers(reportIds) !== null;
  const custom = data.linked && (reportsOpen || libraryOpen) ? deliveriesOf(data) : [];
  // A row shown as a deliverable of its own (its tab above) is not listed again.
  const own = new Set(custom.flatMap((d) => (d.page ? [d.page] : [])));
  const rows = libraryOpen ? data.deliverables.filter((d) => !own.has(d.id)) : [];
  const guides = rows.filter(isGuide);
  const sheets = rows.filter((d) => !isGuide(d) && isSheet(d));
  const others = rows.filter((d) => !isGuide(d) && !isSheet(d));
  const hasLibrary = libraryOpen && data.library.length + others.length > 0;
  const [opsReports, comments] = await Promise.all([
    reportsOpen && data.linked ? listClientReports(reportIds, "Operations") : [],
    custom.length ? listDeliveryComments(customerIds, custom) : {},
  ]);

  const tabs: { key: DeliveryView; label: string }[] = [];
  if (hasAds) tabs.push({ key: "ads", label: "تقارير الإعلانات" });
  if (opsReports.length) tabs.push({ key: "ops", label: "تقارير التشغيل" });
  for (const d of custom) if (!tabs.some((t) => t.key === d.tab.key)) tabs.push(d.tab);
  if (guides.length) tabs.push({ key: "guides", label: "الأدلة الإرشادية" });
  if (sheets.length) tabs.push({ key: "sheets", label: "الشيتات" });
  if (hasLibrary) tabs.push({ key: "library", label: "مكتبة المحتوى الإعلاني" });

  // "content" is the ad tab's second report.
  const wanted = asked === "content" && !hasAds ? undefined : asked;
  const view = wanted === "content" || tabs.some((t) => t.key === wanted) ? wanted! : tabs[0]?.key;
  const tabOf = view === "content" ? "ads" : view;
  const ops = opsReports.find((r) => r.id === report) ?? opsReports[0] ?? null;
  const items = custom.filter((d) => d.tab.key === view);
  // Comments sit on the Notion page of the thing itself, when it has one.
  const threads = await getEditThreads(
    view === "library"
      ? others.map((d) => d.id)
      : view === "guides"
        ? guides.map((d) => d.id)
        : view === "sheets"
          ? sheets.map((d) => d.id)
          : items.flatMap((i) => (i.page ? [i.page] : [])),
  );

  return (
    <>
      <PageHead
        title="التسليمات"
        lead={
          custom.length
            ? "كل ما سلّمناه لك في مكان واحد. اكتب ملاحظاتك على أي تسليم في خانة التعليقات، وتصل لفريق كامبين مباشرة."
            : "كل ما سلّمناه لك في مكان واحد."
        }
      />
      {tabs.length > 1 ? (
        <TabStrip label="أقسام التسليمات" current={tabOf}>
          {tabs.map((t) => (
            <Tab key={t.key} href={href(t.key)} label={t.label} current={t.key === tabOf} className="dl-tab" />
          ))}
        </TabStrip>
      ) : null}

      {tabOf === "ads" ? (
        <nav className="dl-seg" aria-label="تقارير الإعلانات">
          {REPORTS.map((r) => (
            <Tab key={r.key} href={href(r.key)} label={r.label} current={view === r.key} className="dl-seg-item" />
          ))}
        </nav>
      ) : null}

      {view === "ops" && opsReports.length > 1 ? (
        <nav className="dl-seg" aria-label="تقارير التشغيل">
          {opsReports.map((r) => (
            <Tab
              key={r.id}
              href={reportHref(r.id)}
              label={r.name}
              current={r.id === ops?.id}
              className="dl-seg-item"
            />
          ))}
        </nav>
      ) : null}

      {!view ? (
        <ComingSoon>لا توجد تسليمات لحسابك حتى الآن. أول ما نسلّمك شيئًا سيظهر هنا.</ComingSoon>
      ) : view === "ads" ? (
        <PortalReport customerIds={reportIds} tab={sheet} hrefFor={sheetHref} />
      ) : view === "content" ? (
        <CreativeReport customerIds={reportIds} range={range} hrefFor={rangeHref} />
      ) : view === "ops" ? (
        ops ? <ReportFrame src={`/api/report-page/${ops.id}`} title={ops.name} /> : null
      ) : view === "library" ? (
        <DeliverablesView
          deliverables={others}
          library={data.library}
          threads={threads}
          type={type}
          hrefFor={typeHref}
          canRequest={canRequest}
        />
      ) : view === "guides" ? (
        <GuidesView guides={guides} threads={threads} canRequest={canRequest} />
      ) : view === "sheets" ? (
        <SheetsView sheets={sheets} threads={threads} canRequest={canRequest} />
      ) : (
        <ClientDeliveries items={items} comments={comments} threads={threads} canComment={canRequest} />
      )}
    </>
  );
}
