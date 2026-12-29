import Link from "next/link";
import { redirect } from "next/navigation";
import { currentClient, portalData } from "@/lib/portal/session";
import { DashboardView } from "@/components/portal/Views";
import { isAdminEmail, isTeamMember, opensClients } from "@/lib/admin/auth";
import { partnerFor } from "@/lib/partners/notion";
import { onlyTools } from "@/lib/portal/nav";
import { myTools, toolsLink } from "@/lib/solutions/shares";

export default async function Dashboard() {
  const [client, data] = await Promise.all([currentClient(), portalData()]);
  // The director's own account is not a client: no empty client cards.
  if (client.verified && isAdminEmail(client.email) && !data.linked) {
    return <DirectorHome name={client.firstName} />;
  }
  // A team member's own account is not a client either: point them to the team's page.
  if (client.verified && !data.linked && (await isTeamMember())) {
    return <TeamHome name={client.firstName} clients={await opensClients()} />;
  }
  // A partner lands here after signing in. One that is also a client keeps this page, with a way to the other.
  // Notion not answering must not take the client's own page down.
  const partner = client.verified ? await partnerFor(client.email).catch(() => null) : null;
  if (partner && !data.linked && !data.unread) redirect("/partner");
  const instead = data.linked && !data.open.length ? onlyTools(data.open, toolsLink(await myTools())) : null;
  if (instead && !partner) redirect(instead);
  const dashboard = (
    <DashboardView
      name={client.firstName}
      data={data}
      verified={client.verified}
      href={(tab) => `/portal/${tab}`}
      reportHref="/portal/deliverables/content"
    />
  );
  if (!partner) return dashboard;
  return (
    <>
      <div className="p-banner">
        <strong>أنتم أيضًا شركاء لكامبين.</strong>{" "}
        <Link href="/partner" prefetch={false} className="p-link">
          افتح بوابة الشركاء
        </Link>
      </div>
      {dashboard}
    </>
  );
}

function TeamHome({ name, clients }: { name: string; clients: boolean }) {
  return (
    <>
      <h1 className="p-hello">
        مرحبًا،
        <br />
        {name}
      </h1>
      <div className="p-banner">
        <strong>إنت من فريق كامبين.</strong> البوابة دي للعملاء، وحسابك مش مربوط بعميل. افتح{" "}
        <Link href="/team" prefetch={false} className="p-link">
          {clients ? "بوابات العملاء" : "صفحة الفريق"}
        </Link>
        {clients ? " وشوف بوابة أي عميل زي ما هو شايفها، وأكّد استلام الموارد اللي رفعها." : "، ولوحتك هتبقى هناك قريبًا."}
      </div>
    </>
  );
}

function DirectorHome({ name }: { name: string }) {
  return (
    <>
      <h1 className="p-hello">
        مرحبًا،
        <br />
        {name}
      </h1>
      <div className="p-banner">
        <strong>إنت داخل بحساب المدير.</strong> البوابة دي للعملاء، وحسابك مش مربوط بعميل. علشان تشوف بوابة أي
        عميل زي ما هو شايفها، افتح{" "}
        <Link href="/admin/clients" prefetch={false} className="p-link">
          العملاء والصلاحيات
        </Link>{" "}
        ودوس «شوف بوابته».
      </div>
    </>
  );
}
