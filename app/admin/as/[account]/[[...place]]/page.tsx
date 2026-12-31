import Link from "next/link";
import { notFound } from "next/navigation";
import { PartnerView, type PartnerQuery } from "@/components/partners/PartnerView";
import { TryAgain } from "@/components/portal/Bits";
import { Doors } from "@/components/portal/Doors";
import { DoorsShell } from "@/components/portal/DoorsShell";
import { ClientView } from "@/components/portal/ClientView";
import { AlsoPartner, TeamAtPortal } from "@/components/portal/HomeNotes";
import { ToolAsClient } from "@/components/solutions/ToolAsClient";
import { TeamPage } from "@/components/team/TeamPage";
import { isAdminEmail, requireAdmin } from "@/lib/admin/auth";
import { adminSnapshot, teamClients } from "@/lib/admin/data";
import { buyerRates } from "@/lib/partners/rates";
import { getPartner, partnerFor } from "@/lib/partners/notion";
import { onlyTools } from "@/lib/portal/nav";
import { getPortalData } from "@/lib/portal/notion";
import { FAWRY } from "@/lib/solutions/registry";
import { customersWith, toolsAs, toolsLink } from "@/lib/solutions/shares";
import { tabsOf } from "@/lib/solutions/team";

export const dynamic = "force-dynamic";
export const metadata = { title: "معاينة حساب · لوحة المدير" };

const PLACES = { portal: "البوابة", team: "صفحة الفريق", partner: "بوابة الشركاء" };
type Place = keyof typeof PLACES;
type Search = PartnerQuery & {
  tab?: string;
  view?: string;
  sheet?: string;
  type?: string;
  range?: string;
  report?: string;
  meeting?: string;
  month?: string;
};

/**
 * The director sees what one signed-up account sees, read-only, whoever it is:
 * a client, a partner, the team, or someone not linked to anything yet. The
 * pages are the person's own, from the same data; which of them they have
 * follows app/portal/page.tsx, app/team/page.tsx and app/partner/page.tsx.
 */
export default async function ViewAsAccount({
  params,
  searchParams,
}: {
  params: Promise<{ account: string; place?: string[] }>;
  searchParams: Promise<Search>;
}) {
  await requireAdmin();
  const [{ account: id, place: asked }, search, { signups }] = await Promise.all([
    params,
    searchParams,
    adminSnapshot({ tickets: false }),
  ]);
  if (!signups) return <TryAgain />;
  const account = signups.find((s) => s.id === id);
  if (!account || isAdminEmail(account.email)) notFound();

  // An address that is not confirmed opens nothing, whatever it is linked to.
  const { verified } = account;
  const team = verified && account.team;
  const [data, partner] = await Promise.all([
    getPortalData(verified ? account.email : ""),
    verified ? partnerFor(account.email).catch(() => null) : null,
  ]);
  const partnerOnly = Boolean(partner) && !data.linked && !data.unread && !team;
  const places: Place[] = [
    ...(partnerOnly ? [] : ["portal" as const]),
    ...(team ? ["team" as const] : []),
    ...(partner ? ["partner" as const] : []),
  ];
  // Someone on the team starts from their own page: the portal only points them to it.
  const start: Place = team && !data.linked ? "team" : places[0];
  const place = (asked?.[0] ?? start) as Place;
  if ((asked?.length ?? 0) > 1 || !places.includes(place)) notFound();

  const home = `/admin/as/${id}`;
  const base = `${home}/${place}`;
  const name = account.name || account.email.split("@")[0];
  const firstName = name.split(/\s+/)[0];
  // The team's solutions have pages of their own, not linked from /team for everyone.
  const solutions = place === "team" ? await tabsOf({ id, admin: false }).catch(() => []) : [];

  const banner = (
    <div className="container">
      <p className="p-preview">
        إنت شايف الصفحة زي ما <strong>{name}</strong> بيشوفها (للقراءة بس).{" "}
        <Link href={`/admin/signups?open=${id}`} prefetch={false} className="p-link">
          رجوع للمسجّلين
        </Link>
        {places.length > 1 ? (
          <span className="p-preview-note">
            صفحاته:{" "}
            {places.map((p, i) => (
              <span key={p}>
                {i ? " · " : null}
                {p === place ? (
                  <strong aria-current="page">{PLACES[p]}</strong>
                ) : (
                  <Link href={`${home}/${p}`} prefetch={false} className="p-link">
                    {PLACES[p]}
                  </Link>
                )}
              </span>
            ))}
          </span>
        ) : null}
        {solutions.length ? (
          <span className="p-preview-note">ومفتوح له من حلول كامبين: {solutions.map((s) => s.label).join("، ")}.</span>
        ) : null}
      </p>
    </div>
  );

  if (place === "team") {
    const clients = account.clients ? await teamClients().catch(() => null) : "closed";
    return <TeamPage name={firstName} clients={clients} banner={banner} account={{ name: firstName, href: `${home}/portal` }} />;
  }

  if (place === "partner" && partner) {
    return (
      <PartnerView
        partner={await getPartner(partner)}
        q={search}
        rates={buyerRates()}
        href={(p) => (Object.keys(p).length ? `${base}?${new URLSearchParams(p)}` : base)}
        banner={banner}
      />
    );
  }

  if (data.unread) return <TryAgain />;
  if (!data.linked && !team && !partner) {
    return (
      <div className="page">
        <DoorsShell viewer banner={banner}>
          <Doors viewer state={{ kind: "door", verified, request: account.request }} person={{ firstName, email: account.email, company: account.company, phone: account.phone }} />
        </DoorsShell>
      </div>
    );
  }
  const tools = data.linked ? await toolsAs(data.customers, id) : [];
  // Without sections its home is the solution.
  const tab = search.tab ?? (partner ? undefined : onlyTools(data.open, toolsLink(tools))?.replace("/portal/", ""));
  const { view, sheet, type, range, report, meeting, month } = search;
  return (
    <ClientView
      data={data}
      base={base}
      person={{ name: firstName, verified }}
      tools={tools}
      tool={
        tab?.startsWith("tools") && tools.length ? (
          <ToolAsClient tools={tools} base={base} tab={tab} month={month} customerIds={await customersWith(FAWRY, data.customers, id)} />
        ) : undefined
      }
      home={
        team && !data.linked
          ? { note: <TeamAtPortal name={firstName} clients={account.clients} href={`${home}/team`} />, only: true }
          : partner
            ? { note: <AlsoPartner href={`${home}/partner`} /> }
            : undefined
      }
      tab={tab}
      view={view}
      sheet={sheet}
      type={type}
      range={range}
      report={report}
      meeting={meeting}
      banner={banner}
    />
  );
}
