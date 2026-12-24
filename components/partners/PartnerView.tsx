import { notFound } from "next/navigation";
import { SECTION_LABEL } from "@/lib/partners/labels";
import { SECTIONS, type Partner, type Section } from "@/lib/partners/types";
import { countryLabel } from "@/lib/portfolio";
import { FeedbackForm, ReferForm, type PartnerAction } from "./Forms";
import { PartnerShell } from "./PartnerShell";
import { ClientPage, Clients, FeedbackRead, Meetings, Overview, Portfolio, Referrals, type Href } from "./Views";

export type PartnerQuery = { tab?: string; client?: string; from?: string; show?: string };

/**
 * The whole partner portal at one address, by ?tab=. The partner's own visit
 * (/partner), the director's "view as partner" and the local preview all show
 * this. Without the two actions it is read-only.
 */
export function PartnerView({
  partner: raw,
  q,
  href,
  banner,
  account,
  feedback,
  refer,
}: {
  partner: Partner;
  q: PartnerQuery;
  href: Href;
  banner?: React.ReactNode;
  account?: boolean;
  feedback?: (clientId: string) => PartnerAction;
  refer?: PartnerAction;
}) {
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
      sections={partner.sections}
      current={tab}
      hrefs={Object.fromEntries(SECTIONS.map((s) => [s, href(s === "overview" ? {} : { tab: s })])) as Record<Section, string>}
      banner={banner}
      account={account}
    >
      {unread.length ? (
        <p role="alert" className="p-notice p-notice-err">
          تعذّر تحميل: {unread.map((s) => SECTION_LABEL[s]).join("، ")}. حدّث الصفحة بعد نصف دقيقة.
        </p>
      ) : null}
      {page()}
    </PartnerShell>
  );
}
