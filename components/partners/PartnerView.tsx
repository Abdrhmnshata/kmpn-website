import { notFound } from "next/navigation";
import type { Rates } from "@/lib/partners/buyers";
import { SECTION_LABEL } from "@/lib/partners/labels";
import { type Partner, type Section } from "@/lib/partners/types";
import { countryLabel } from "@/lib/portfolio";
import { BUYER_TAB, BUYER_TABS, BuyerOverview, Commissions, Guide, Opportunities, type BuyerTab } from "./BuyerViews";
import { FeedbackForm, OpportunityForm, ReferForm, type PartnerAction } from "./Forms";
import { PartnerShell, type ShellItem } from "./PartnerShell";
import { ClientPage, Clients, FeedbackRead, Meetings, Overview, Portfolio, Referrals, type Href } from "./Views";

export type PartnerQuery = { tab?: string; client?: string; from?: string; show?: string };

const ICON: Record<Section, ShellItem["icon"]> = {
  overview: "home",
  clients: "projects",
  referrals: "finance",
  portfolio: "deliverables",
  meetings: "meetings",
};
const BUYER_ICON: Record<BuyerTab, ShellItem["icon"]> = {
  overview: "home",
  opportunities: "projects",
  commissions: "finance",
  guide: "support",
};

type Props = {
  partner: Partner;
  q: PartnerQuery;
  href: Href;
  banner?: React.ReactNode;
  account?: boolean;
  feedback?: (clientId: string) => PartnerAction;
  refer?: PartnerAction;
  /** For a media buyer's guide. */
  rates?: Rates;
};

const Unread = ({ what }: { what: string }) => (
  <p role="alert" className="p-notice p-notice-err">
    تعذّر تحميل: {what}. حدّث الصفحة بعد نصف دقيقة.
  </p>
);

/** The same portal for a media buyer: their opportunities and commissions, and nothing of a partner's. */
function BuyerView({ partner, q, href, banner, account, refer, rates }: Props) {
  const tab = (q.tab ?? "overview") as BuyerTab;
  if (!BUYER_TABS.includes(tab)) notFound();
  return (
    <PartnerShell
      name={partner.name}
      items={BUYER_TABS.map((t) => ({ key: t, label: BUYER_TAB[t], icon: BUYER_ICON[t], href: href(t === "overview" ? {} : { tab: t }) }))}
      current={tab}
      banner={banner}
      account={account}
    >
      {partner.unread?.length ? <Unread what={BUYER_TAB.opportunities} /> : null}
      {tab === "opportunities" ? (
        <Opportunities partner={partner}>{refer ? <OpportunityForm action={refer} /> : null}</Opportunities>
      ) : tab === "commissions" ? (
        <Commissions partner={partner} />
      ) : tab === "guide" ? (
        <Guide rates={rates} />
      ) : (
        <BuyerOverview partner={partner} href={href} add={Boolean(refer)} />
      )}
    </PartnerShell>
  );
}

/**
 * The whole partner portal at one address, by ?tab=. The partner's own visit
 * (/partner), the director's "view as partner" and the local preview all show
 * this. Without the two actions it is read-only.
 */
export function PartnerView(props: Props) {
  return props.partner.kind === "buyer" ? <BuyerView {...props} /> : <CompanyView {...props} />;
}

function CompanyView({ partner: raw, q, href, banner, account, feedback, refer }: Props) {
  const partner: Partner = { ...raw, clients: raw.clients.map((c) => ({ ...c, country: countryLabel(c.country) })) };
  const tab = (q.tab ?? "overview") as Section;
  if (!partner.sections.includes(tab)) notFound();
  const unread = partner.unread ?? [];

  const page = () => {
    if (tab === "clients") {
      if (!q.client) return <Clients partner={partner} href={href} />;
      const client = partner.clients.find((c) => c.id === q.client);
      if (!client) {
        if (unread.includes("clients")) return <Clients partner={partner} href={href} />;
        notFound();
      }
      return (
        <ClientPage client={client} href={href}>
          {feedback ? <FeedbackForm action={feedback(client.id)} feedback={client.feedback} /> : <FeedbackRead feedback={client.feedback} />}
        </ClientPage>
      );
    }
    if (tab === "referrals")
      return (
        <Referrals partner={partner} from={q.from === "partner" ? "partner" : "kmpn"} href={href}>
          {refer ? <ReferForm action={refer} /> : null}
        </Referrals>
      );
    if (tab === "portfolio") return <Portfolio partner={partner} show={q.show === "shopify" ? "shopify" : "studio"} href={href} />;
    if (tab === "meetings") return <Meetings partner={partner} />;
    return <Overview partner={partner} href={href} />;
  };

  return (
    <PartnerShell
      name={partner.name}
      items={partner.sections.map((s) => ({ key: s, label: SECTION_LABEL[s], icon: ICON[s], href: href(s === "overview" ? {} : { tab: s }) }))}
      current={tab}
      banner={banner}
      account={account}
    >
      {unread.length ? <Unread what={unread.map((s) => SECTION_LABEL[s]).join("، ")} /> : null}
      {page()}
    </PartnerShell>
  );
}
