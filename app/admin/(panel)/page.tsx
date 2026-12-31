import { requireAdmin } from "@/lib/admin/auth";
import Link from "next/link";
import { adminSnapshot } from "@/lib/admin/data";
import { Empty, PageHead, Status } from "@/components/portal/Bits";
import { SignupsSetup, SourceErrors, Stat } from "@/components/admin/AdminBits";
import { askLabel } from "@/lib/portal/doors";
import { TICKET_STATUS, formatDate } from "@/lib/portal/format";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  await requireAdmin();
  const { clients, signups, tickets, partners, errors, clientById, outside, asks } = await adminSnapshot({ partners: true });
  const waiting = signups?.filter(asks) ?? [];
  const idle = signups?.filter((s) => outside(s) && !asks(s)) ?? [];
  const unconfirmed = signups?.filter((s) => !s.verified) ?? [];
  const open = tickets.filter((t) => t.status === "new" || t.status === "progress");
  const onPortal = clients.filter((c) => c.emails.length);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const newPartners = partners?.filter((p) => new Date(p.created).getTime() > weekAgo) ?? [];

  return (
    <>
      <PageHead title="لوحة المدير" lead="مين سجّل في بوابة العملاء، مين مربوط بأنهي عميل وبيشوف إيه، والتذاكر المفتوحة." />
      <SourceErrors errors={errors} />
      {signups === null && !errors.length ? <SignupsSetup /> : null}

      <div className="a-stats">
        <Stat
          label="حسابات مسجّلة"
          value={signups ? signups.length : "—"}
          sub={signups ? `${unconfirmed.length} لسه مأكدوش الإيميل` : undefined}
          href="/admin/signups"
        />
        <Stat
          label="طلبات مستنية موافقتك"
          value={signups ? waiting.length : "—"}
          sub={signups ? `${idle.length} لسه ما كملوش طلبهم` : undefined}
          href="/admin/signups?filter=waiting"
          alert={waiting.length > 0}
        />
        <Stat
          label="تذاكر مفتوحة"
          value={open.length}
          sub={`${tickets.filter((t) => t.status === "new").length} جديدة`}
          href="/admin/support"
          alert={open.some((t) => t.status === "new")}
        />
        <Stat label="عملاء على البوابة" value={onPortal.length} sub={`من ${clients.length} عميل في KC`} href="/admin/clients" />
        <Stat
          label="طلبات الشراكة"
          value={partners ? partners.length : "—"}
          sub={partners ? `${newPartners.length} في آخر 7 أيام` : undefined}
          href="/admin/partners"
          alert={newPartners.length > 0}
        />
      </div>

      <div className="p-grid">
        <section className="card p-card">
          <div className="p-card-head">
            <h2>طلبات مستنية موافقتك</h2>
            <Link href="/admin/signups?filter=waiting" prefetch={false} className="p-link" style={{ fontSize: 14 }}>
              راجعهم ←
            </Link>
          </div>
          {waiting.length ? (
            <ul className="p-mini">
              {waiting.slice(0, 5).map((s) => (
                <li key={s.id}>
                  <span>
                    <Link href={`/admin/signups?open=${s.id}`} prefetch={false} className="p-link">
                      {s.name || s.email}
                    </Link>
                    {s.request ? (
                      <span className="p-meta">
                        {" "}
                        · {askLabel(s.request)}
                        {s.request.company ? (
                          <>
                            {" "}
                            · <bdi>{s.request.company}</bdi>
                          </>
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                  <span className="p-meta">{formatDate(s.request?.at || s.created)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{signups ? "راجعت كل الطلبات. مفيش حاجة مستنياك." : "محتاج مفتاح Supabase علشان تظهر."}</Empty>
          )}
        </section>

        <section className="card p-card">
          <div className="p-card-head">
            <h2>تذاكر محتاجة رد</h2>
            <Link href="/admin/support" prefetch={false} className="p-link" style={{ fontSize: 14 }}>
              عرض الكل ←
            </Link>
          </div>
          {open.length ? (
            <ul className="p-mini">
              {open.slice(0, 5).map((t) => (
                <li key={t.id}>
                  <span>
                    {t.subject}
                    <span className="p-meta">
                      {" "}
                      · {t.customerIds.map((id) => clientById(id)?.company).filter(Boolean).join("، ") || t.email}
                    </span>
                  </span>
                  <Status label={TICKET_STATUS[t.status][0]} tone={TICKET_STATUS[t.status][1]} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>مفيش تذاكر مفتوحة.</Empty>
          )}
        </section>
      </div>
    </>
  );
}
