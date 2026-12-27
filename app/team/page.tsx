import Link from "next/link";
import { Header } from "@/components/Header";
import { Empty, PageHead } from "@/components/portal/Bits";
import { requireTeam } from "@/lib/admin/auth";
import { teamClients } from "@/lib/admin/data";

export const dynamic = "force-dynamic";

/** The team's way in: every client with a portal; each opens it read-only. */
export default async function TeamHome() {
  const me = await requireTeam("/team");
  const clients = await teamClients().catch((err) => {
    console.error("[team] clients:", err instanceof Error ? err.message : err);
    return null;
  });

  return (
    <div className="page">
      <Header ctaHref="/contact" />
      <main className="container" style={{ paddingBlock: "48px 96px", display: "grid", gap: 20 }}>
        <PageHead
          title="بوابات العملاء"
          lead={`أهلاً ${me.firstName}. افتح بوابة أي عميل وشوفها زي ما هو شايفها. في «الموارد المطلوبة» تقدر تأكد استلام اللي العميل رفعه.`}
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
      </main>
    </div>
  );
}
