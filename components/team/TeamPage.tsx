import Link from "next/link";
import { Header } from "@/components/Header";
import { Empty, PageHead, Status } from "@/components/portal/Bits";
import type { AdminClient } from "@/lib/portal/notion";

/** What the rest of the team will find here. Nothing is read or linked until each one is ready. */
const SOON = ["مهامك", "طلباتك", "مرتبك", "حضورك ورصيد إجازاتك", "أدواتك"];

/**
 * /team as one person sees it: the clients' portals for who the director gave
 * them to, a page that is on its way, and no client named, for everyone else.
 * The director's preview (/admin/as) shows it too, with its note and the
 * person's own name in the header.
 */
export function TeamPage({
  name,
  clients,
  banner,
  account,
}: {
  name: string;
  /** "closed" when this person does not open the clients; null when Notion did not answer. */
  clients: AdminClient[] | null | "closed";
  banner?: React.ReactNode;
  account?: { name: string; href: string };
}) {
  return (
    <div className="page">
      <Header ctaHref="/contact" account={account} />
      {banner}
      <main className="container" style={{ paddingBlock: "48px 96px", display: "grid", gap: 20 }}>
        {clients === "closed" ? <Soon name={name} /> : <Clients name={name} clients={clients} />}
      </main>
    </div>
  );
}

function Clients({ name, clients }: { name: string; clients: AdminClient[] | null }) {
  return (
    <>
      <PageHead
        title="بوابات العملاء"
        lead={`أهلاً ${name}. افتح بوابة أي عميل وشوفها زي ما هو شايفها. في «الموارد المطلوبة» تقدر تأكد استلام اللي العميل رفعه.`}
      />
      <Link href="/team/solutions" prefetch={false} className="p-link" style={{ justifySelf: "start", fontSize: 15 }}>
        حلول كامبين: الأدوات اللي بنيناها، ومنها Creative reporting ←
      </Link>
      <Link href="/team/activity" prefetch={false} className="p-link" style={{ justifySelf: "start", fontSize: 15 }}>
        سجل النشاط: مين دخل من العملاء وإمتى ←
      </Link>
      {clients === null ? (
        <Empty>تعذّر تحميل العملاء من نوشن الآن. جرّب بعد دقيقة.</Empty>
      ) : clients.length ? (
        <div className="p-list">
          {clients.map((c) => (
            <Link key={c.id} href={`/team/${c.id}`} prefetch={false} className="card p-row">
              <strong>{c.company}</strong>
              {c.services.length ? <span className="p-meta">{c.services.join(" · ")}</span> : null}
            </Link>
          ))}
        </div>
      ) : (
        <Empty>مفيش عملاء ليهم بوابة لسه.</Empty>
      )}
    </>
  );
}

function Soon({ name }: { name: string }) {
  return (
    <>
      <PageHead title={`أهلاً ${name}`} lead="لوحتك قريبًا. لسه بنجهّزها، وهتلاقي فيها:" />
      <ul className="p-list" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {SOON.map((label) => (
          <li key={label} className="card p-row">
            <strong>{label}</strong>
            <Status label="قريبًا" tone="off" />
          </li>
        ))}
      </ul>
    </>
  );
}
