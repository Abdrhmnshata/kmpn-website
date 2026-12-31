import Link from "next/link";
import { Empty, PageHead, Status } from "@/components/portal/Bits";
import { formatDate, formatMoney, meetingLabel } from "@/lib/portal/format";
import { countryLabel, displayHost, studioServiceLabel } from "@/lib/portfolio";
import {
  FIT_LABEL,
  PAYMENT_LABEL,
  PAYMENT_TONE,
  STAGE_LABEL,
  STAGE_TONE,
  clientsCount,
  companyLabel,
  priorityLabel,
  projectLabel,
  sides,
} from "@/lib/partners/labels";
import {
  commission,
  totals,
  type ClientRow,
  type Cover,
  type Deal,
  type Direction,
  type Feedback,
  type Partner,
  type Stage,
} from "@/lib/partners/types";
import { ClientsTable } from "./ClientsTable";

/** The partner portal's pages. `href` builds the address of another page. */
export type Href = (params: Record<string, string>) => string;

export function Stat({ label, value, note, dark }: { label: string; value: React.ReactNode; note?: string; dark?: boolean }) {
  return (
    <div className={`card pt-stat${dark ? " is-dark" : ""}`}>
      <p>{label}</p>
      <strong>{value}</strong>
      {note ? <small>{note}</small> : null}
    </div>
  );
}

const Out = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="p-link">
    {children}
  </a>
);

export const Host = ({ url }: { url: string }) => (
  <Out href={url}>
    <bdi dir="ltr">{displayHost(url)}</bdi>
  </Out>
);

export const Money = ({ children }: { children: string }) => <bdi dir="ltr">{children}</bdi>;

function Tabs({ items, label }: { items: { label: string; count: number; href: string; current: boolean }[]; label: string }) {
  return (
    <nav className="pt-tabs" aria-label={label}>
      {items.map((t) => (
        <Link key={t.label} href={t.href} prefetch={false} aria-current={t.current ? "page" : undefined}>
          <bdi>{t.label}</bdi> <span>{t.count}</span>
        </Link>
      ))}
    </nav>
  );
}

export function Overview({ partner, href }: { partner: Partner; href: Href }) {
  const waiting = partner.clients.filter((c) => c.stage === "Awaiting Feedback");
  // A client can be on both lists once it is referred: count it once.
  const at = (stage: Stage) =>
    new Set(
      [...partner.clients.map((c) => ({ name: c.name, stage: c.stage })), ...partner.deals.map((d) => ({ name: d.client, stage: d.stage }))]
        .filter((x) => x.stage === stage)
        .map((x) => x.name.trim().toLowerCase()),
    ).size;
  const lost = partner.unread?.includes("clients") ?? false;
  const has = (s: "clients" | "referrals") => partner.sections.includes(s);
  return (
    <>
      <PageHead title={`أهلًا، ${partner.name}`} lead="العملاء الذين يمكننا العمل معهم سويًا، وأين وصل كل واحد." />
      <div className="pt-stats">
        {has("clients") ? (
          <>
            <Stat label="عملاء مقترحون" value={lost ? "—" : partner.clients.length} />
            <Stat label="بانتظار رأيكم" value={lost ? "—" : waiting.length} dark />
          </>
        ) : null}
        <Stat label="اجتماعات محددة" value={lost ? "—" : at("Meeting Scheduled")} />
        <Stat label="اتفاقات تمت" value={lost ? "—" : at("Closed Won")} />
      </div>
      {has("clients") && partner.clients.length ? (
        <section className="card pt-next">
          <div>
            <h2>الخطوة التالية</h2>
            <p>
              {waiting.length
                ? `${clientsCount(waiting.length)} بانتظار رأيكم. بعد ردكم نتواصل مع العميل ونرتب الاجتماع.`
                : "راجعتم كل العملاء. سنحدّث حالة كل عميل هنا."}
            </p>
          </div>
          {waiting.length ? (
            <Link href={href({ tab: "clients", client: waiting[0].id })} prefetch={false} className="btn-primary p-small-btn">
              <span>
                ابدأ بـ <bdi>{waiting[0].name}</bdi>
              </span>
            </Link>
          ) : null}
        </section>
      ) : null}
      {has("referrals") ? (
        <section className="card pt-panel">
          <div className="p-card-head">
            <h2>العمولات المستحقة</h2>
            <Link href={href({ tab: "referrals" })} prefetch={false} className="p-link">
              كل الترشيحات
            </Link>
          </div>
          <dl className="pt-pair">
            {(["kmpn", "partner"] as const).map((from) => {
              const [payer, receiver] = sides(from, partner.name);
              return (
                <div key={from}>
                  <dt>
                    من {payer} إلى {receiver}
                  </dt>
                  <dd>
                    <Money>{totals(partner.deals.filter((d) => d.from === from), "Due")}</Money>
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      ) : null}
      {has("clients") && partner.clients.length ? (
        <section className="card pt-panel">
          <div className="p-card-head">
            <h2>العملاء المقترحون</h2>
            <Link href={href({ tab: "clients" })} prefetch={false} className="p-link">
              عرض الكل ({partner.clients.length})
            </Link>
          </div>
          <ClientsTable rows={partner.clients.slice(0, 6)} base={href({ tab: "clients" })} />
        </section>
      ) : null}
    </>
  );
}

export function Clients({ partner, href }: { partner: Partner; href: Href }) {
  return (
    <>
      <PageHead title="العملاء المقترحون" lead="افتح أي عميل لتشاهد تفاصيله وتكتب رأيك." />
      {partner.clients.length ? (
        <section className="card pt-panel">
          <ClientsTable rows={partner.clients} base={href({ tab: "clients" })} filters />
        </section>
      ) : partner.unread?.includes("clients") ? null : (
        <Empty>لا يوجد عملاء مقترحون بعد.</Empty>
      )}
    </>
  );
}

const Facts = ({ facts }: { facts: [string, React.ReactNode][] }) => (
  <dl className="pt-facts">
    {facts.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);

export function ClientPage({ client, href, children }: { client: ClientRow; href: Href; children: React.ReactNode }) {
  return (
    <>
      <Link href={href({ tab: "clients" })} prefetch={false} className="p-link pt-back">
        → كل العملاء
      </Link>
      <div className="pt-title">
        <PageHead title={<bdi>{client.name}</bdi>} />
        <Status label={STAGE_LABEL[client.stage]} tone={STAGE_TONE[client.stage]} />
      </div>
      <div className="p-split">
        <section className="card pt-panel">
          <h2>التفاصيل</h2>
          <Facts
            facts={[
              ["المتجر", client.store ? <Host url={client.store} /> : "—"],
              ["الدولة", client.country ?? "—"],
              ["حالة الشركة", companyLabel(client.companyStatus) ?? "—"],
              ["الأولوية", priorityLabel(client.priority) ?? "—"],
              ["مشروعه مع كامبين", projectLabel(client.projectStatus) ?? "—"],
              ["مع كامبين منذ", client.since ? formatDate(client.since) : (client.year ?? "—")],
            ]}
          />
        </section>
        <section className="card pt-panel">
          <h2>رأيكم</h2>
          <p className="p-meta">بناءً عليه نتواصل مع العميل ونرتب لكم اجتماعًا معه.</p>
          {children}
        </section>
      </div>
    </>
  );
}

/** What the partner answered, for the director's read-only view. */
export function FeedbackRead({ feedback }: { feedback: Feedback | null }) {
  if (!feedback) return <p>لم يصل رد بعد.</p>;
  return (
    <Facts
      facts={[
        ["مناسب؟", feedback.fit ? FIT_LABEL[feedback.fit] : "—"],
        ["الرأي", feedback.text || "—"],
        ["الخدمات المناسبة", feedback.services || "—"],
        ["مواعيد الاجتماع", feedback.times || "—"],
      ]}
    />
  );
}

function DealsTable({ deals }: { deals: Deal[] }) {
  return (
    <table className="pt-table">
      <thead>
        <tr>
          <th>العميل</th>
          <th>الخدمة</th>
          <th className="is-num">قيمة الاتفاق</th>
          <th className="is-num">النسبة</th>
          <th className="is-num">العمولة</th>
          <th>الحالة</th>
          <th>الدفع</th>
        </tr>
      </thead>
      <tbody>
        {deals.map((d) => {
          const c = commission(d);
          return (
            <tr key={d.id}>
              <td data-label="العميل">
                <strong>
                  <bdi>{d.client}</bdi>
                </strong>
                {d.store ? (
                  <small>
                    <Host url={d.store} />
                  </small>
                ) : null}
              </td>
              <td data-label="الخدمة">{d.service || "—"}</td>
              <td data-label="قيمة الاتفاق" className="is-num">
                <Money>{formatMoney(d.value, d.currency)}</Money>
              </td>
              <td data-label="النسبة" className="is-num">
                <Money>{d.rate === null ? "—" : `${d.rate}%`}</Money>
              </td>
              <td data-label="العمولة" className="is-num">
                <strong>
                  <Money>{formatMoney(c, d.currency)}</Money>
                </strong>
              </td>
              <td data-label="الحالة">
                <Status label={STAGE_LABEL[d.stage]} tone={STAGE_TONE[d.stage]} />
              </td>
              <td data-label="الدفع">
                <Status label={PAYMENT_LABEL[d.payment]} tone={PAYMENT_TONE[d.payment]} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Referrals({ partner, from, href, children }: { partner: Partner; from: Direction; href: Href; children?: React.ReactNode }) {
  const side = (f: Direction) => partner.deals.filter((d) => d.from === f);
  const deals = side(from);
  const [payer, receiver] = sides(from, partner.name);
  return (
    <>
      <PageHead title="الترشيحات" lead="العمولة لمن رشّح العميل، بعد إتمام الاتفاق." />
      <Tabs
        label="اتجاه الترشيح"
        items={[
          { label: "رشّحتهم كامبين", count: side("kmpn").length, href: href({ tab: "referrals" }), current: from === "kmpn" },
          { label: `رشّحتهم ${partner.name}`, count: side("partner").length, href: href({ tab: "referrals", from: "partner" }), current: from === "partner" },
        ]}
      />
      <div className="pt-stats is-three">
        <Stat label="اتفاقات تمت" value={deals.filter((d) => d.stage === "Closed Won").length} note={`من ${deals.length}`} />
        <Stat label="عمولة مستحقة" value={<Money>{totals(deals, "Due")}</Money>} note={`من ${payer} إلى ${receiver}`} dark />
        <Stat label="عمولة مدفوعة" value={<Money>{totals(deals, "Paid")}</Money>} note={`من ${payer} إلى ${receiver}`} />
      </div>
      {deals.length ? (
        <section className="card pt-panel">
          <DealsTable deals={deals} />
        </section>
      ) : partner.unread?.includes("referrals") ? null : from === "kmpn" ? (
        <Empty
          action={
            partner.sections.includes("clients") ? (
              <Link href={href({ tab: "clients" })} prefetch={false} className="btn-outline p-small-btn">
                راجع العملاء المقترحين
              </Link>
            ) : null
          }
        >
          لا توجد ترشيحات بعد. ينتقل العميل المقترح إلى هنا بعد أن نعرّفكم عليه.
        </Empty>
      ) : (
        <Empty>لا توجد ترشيحات بعد.</Empty>
      )}
      {from === "partner" && children ? (
        <section className="card pt-panel">
          <h2>رشّح عميلًا لكامبين</h2>
          {children}
        </section>
      ) : null}
    </>
  );
}

/** The project's image; its name stands in when there is none. */
function Shot({ cover, name }: { cover?: Cover | null; name: string }) {
  return (
    <div className="pt-shot">
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover.src} width={cover.width} height={cover.height} alt="" loading="lazy" decoding="async" />
      ) : (
        <span aria-hidden="true" dir="auto">
          {name}
        </span>
      )}
    </div>
  );
}

export function Portfolio({ partner, show, href }: { partner: Partner; show: "studio" | "shopify"; href: Href }) {
  return (
    <>
      <PageHead title="أعمال كامبين" lead="مشاريع يمكنكم مشاركتها مع عملائكم." />
      <Tabs
        label="نوع الأعمال"
        items={[
          { label: "الهويات", count: partner.studio.length, href: href({ tab: "portfolio" }), current: show === "studio" },
          { label: "المتاجر", count: partner.shopify.length, href: href({ tab: "portfolio", show: "shopify" }), current: show === "shopify" },
        ]}
      />
      <div className="pt-cards">
        {show === "studio"
          ? partner.studio.map((s) => (
              <article key={s.id} className="card">
                <Shot cover={s.cover} name={s.name} />
                <div className="pt-card-text">
                  <h2>
                    <bdi>{s.name}</bdi>
                  </h2>
                  <p className="p-meta">{[countryLabel(s.market), s.year].filter(Boolean).join(" · ")}</p>
                  {s.types.length ? <p>{s.types.map(studioServiceLabel).filter(Boolean).join("، ")}</p> : null}
                  {s.brandBook || s.caseStudy ? (
                    <p className="pt-links">
                      {s.caseStudy ? <Out href={s.caseStudy}>دراسة الحالة</Out> : null}
                      {s.brandBook ? <Out href={s.brandBook}>دليل الهوية</Out> : null}
                    </p>
                  ) : null}
                </div>
              </article>
            ))
          : partner.shopify.map((s) => (
              <article key={s.id} className="card">
                <Shot cover={s.cover} name={s.name} />
                <div className="pt-card-text">
                  <h2>
                    <bdi>{s.name}</bdi>
                  </h2>
                  <p className="p-meta">{[s.year, companyLabel(s.status) ?? projectLabel(s.projectStatus)].filter(Boolean).join(" · ")}</p>
                  {s.store ? (
                    <p className="pt-links">
                      <Host url={s.store} />
                    </p>
                  ) : null}
                </div>
              </article>
            ))}
      </div>
    </>
  );
}

export function Meetings({ partner }: { partner: Partner }) {
  return (
    <>
      <PageHead title="الاجتماعات" lead={`اجتماعات كامبين و${partner.name}.`} />
      {partner.meetings.length ? (
        <div className="pt-list">
          {partner.meetings.map((m) => {
            const [label, tone] = meetingLabel(m.status ?? "", m.date);
            return (
              <article key={m.id} className="card p-row">
                <div className="p-row-main">
                  <h2>
                    <bdi>{m.name}</bdi>
                  </h2>
                  <p>{formatDate(m.date)}</p>
                </div>
                <div className="p-row-side">
                  {m.recording ? <Out href={m.recording}>التسجيل</Out> : null}
                  {m.status ? <Status label={label} tone={tone} /> : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : partner.unread?.includes("meetings") ? null : (
        <Empty>لا توجد اجتماعات بعد.</Empty>
      )}
    </>
  );
}
