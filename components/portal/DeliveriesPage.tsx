import { currentClient, portalAccess, portalData } from "@/lib/portal/session";
import { pageOpen } from "@/lib/portal/nav";
import { NotLinked } from "./Bits";
import { Deliveries, deliveryView, type DeliveryView } from "./Deliveries";
import { Closed } from "./Closed";

const BASE = "/portal/deliverables";

/** Tabs with their own address; any other tab is /portal/deliverables?d=<tab>. */
const PATHS: Record<string, string> = {
  content: `${BASE}/content`,
  library: `${BASE}/library`,
  ops: `${BASE}/operations`,
};

export type DeliveriesSearch = { tab?: string; type?: string; range?: string; report?: string; d?: string };

/** /portal/deliverables (the client's first tab, or ?d=<tab>), …/content, …/library and …/operations. */
export async function DeliveriesPage({
  view: asked,
  searchParams,
}: {
  view?: DeliveryView;
  searchParams: Promise<DeliveriesSearch>;
}) {
  const access = await portalAccess();
  if (!pageOpen("deliverables", access.open)) return <Closed title="التسليمات" page="deliverables" access={access} />;
  const [client, data, { tab, type, range, report, d }] = await Promise.all([currentClient(), portalData(), searchParams]);
  // A sheet tab on its own (?tab=Dec-OT) is an older link to the performance sheet.
  const view = asked ?? deliveryView(d) ?? (tab ? "ads" : undefined);
  const href = (v: DeliveryView) => PATHS[v] ?? `${BASE}?d=${encodeURIComponent(v)}`;

  return (
    <>
      {!data.linked ? <NotLinked verified={client.verified} unread={data.unread} /> : null}
      <Deliveries
        data={data}
        view={view}
        href={href}
        sheet={tab}
        sheetHref={(title) => `${href("ads")}&tab=${encodeURIComponent(title)}`}
        type={type}
        typeHref={(t) => (t ? `${href("library")}?type=${encodeURIComponent(t)}` : href("library"))}
        range={range}
        rangeHref={(r) => `${href("content")}?range=${r}`}
        report={report}
        reportHref={(id) => `${href("ops")}?report=${id}`}
        canRequest={client.verified}
      />
    </>
  );
}
