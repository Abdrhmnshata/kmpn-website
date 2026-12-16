import Link from "next/link";
import { Suspense } from "react";
import type { PortalData, Project, Ticket } from "@/lib/portal/notion";
import {
  INVOICE_STATUS,
  TICKET_STATUS,
  canReceiveResource,
  canSendResource,
  contractKind,
  contractStatus,
  customerStatus,
  deliverableStatus,
  formatDate,
  formatMoney,
  formatRange,
  isAwaiting,
  isDoneProject,
  isPendingResource,
  isSentResource,
  meetingLabel,
  projectStatus,
  resourceStatus,
  serviceLabel,
} from "@/lib/portal/format";
import { meetingOpens, type Section } from "@/lib/portal/layer";
import { PORTAL_NAV, pageOpen } from "@/lib/portal/nav";
import { reportForCustomers } from "@/lib/reports/clients";
import { Empty, NotLinked, PageHead, Status } from "./Bits";
import { ProjectsTimeline } from "./ClientDeliveries";
import { ItemComments } from "./ItemComments";
import { ReceiveResource, ResourceRow } from "./ResourceUpload";
import { Icon } from "./ShellIcons";
import { AdsSnapshot, AdsSnapshotSkeleton } from "@/components/report/AdsSnapshot";
import { hasCreativeReport } from "@/lib/reports/creative";

/**
 * The portal's screens, fed only by PortalData (already filtered by the
 * layer in lib/portal/layer.ts). Shared by /portal and the local preview.
 */

export type Tab =
  | "projects"
  | "deliverables"
  | "contracts"
  | "resources"
  | "meetings"
  | "invoices"
  | "reports"
  | "support";
export type HrefFor = (tab: Tab) => string;

/* ------------------------------------------------------------ helpers ---- */

/** Top-level projects with their sub-projects, open ones first. */
function tree(projects: Project[]) {
  const ids = new Set(projects.map((p) => p.id));
  const children = new Map<string, Project[]>();
  const top: Project[] = [];
  for (const p of projects) {
    if (p.parentId && ids.has(p.parentId)) {
      children.set(p.parentId, [...(children.get(p.parentId) ?? []), p]);
    } else {
      top.push(p);
    }
  }
  const order = (a: Project, b: Project) =>
    Number(isDoneProject(a.status)) - Number(isDoneProject(b.status)) ||
    (a.start ?? "9").localeCompare(b.start ?? "9");
  top.sort(order);
  children.forEach((list) => list.sort(order));
  return { top, children };
}

function Card({
  title,
  href,
  count,
  hidden,
  children,
}: {
  title: string;
  href: string;
  count?: string;
  /** For a section closed for this client. */
  hidden?: boolean;
  children: React.ReactNode;
}) {
  if (hidden) return null;
  return (
    <section className="card p-card">
      <div className="p-card-head">
        <h2>
          {title}
          {count ? <span className="p-count num">{count}</span> : null}
        </h2>
        <Link href={href} prefetch={false} className="p-link" style={{ fontSize: 14 }}>
          عرض الكل ←
        </Link>
      </div>
      {children}
    </section>
  );
}

/* ----------------------------------------------------------- dashboard ---- */

export function DashboardView({
  name,
  data,
  verified,
  href,
  reportHref,
}: {
  name: string;
  data: PortalData;
  verified: boolean;
  href: HrefFor;
  /** The creative report's page (the home's ad summary links there). */
  reportHref: string;
}) {
  const { top } = tree(data.projects);
  const openProjects = top.filter((p) => !isDoneProject(p.status));
  const awaiting = data.resources.filter((r) => isAwaiting(r.status));
  const report = reportForCustomers(data.customers.map((c) => c.id));
  const show = (s: Section) => data.open.includes(s);
  const adsSummary = Boolean(report && show("reports") && hasCreativeReport(report.slug));
  const inProgress = data.library.filter((i) => i.stage !== "done" && i.stage !== "paused");
  const openTickets = data.tickets.filter((t) => t.status === "new" || t.status === "progress");
  const stats = [
    { key: "projects", show: show("projects"), icon: "projects", value: openProjects.length, label: "مشروع جارٍ", href: href("projects") },
    {
      key: "resources",
      show: show("resources"),
      icon: "account",
      value: awaiting.length,
      label: "موارد مطلوبة",
      note: "يتوقف عليها تنفيذ المشاريع",
      href: href("resources"),
      alert: awaiting.length > 0,
    },
    { key: "library", show: show("deliverables"), icon: "deliverables", value: inProgress.length, label: "محتوى قيد التنفيذ", href: href("deliverables") },
    { key: "support", show: show("support"), icon: "support", value: openTickets.length, label: "تذكرة مفتوحة", href: href("support") },
  ] as const;
  const soon = PORTAL_NAV.filter((item) => !pageOpen(item.key, data.open)).map((item) => item.label);
  const unpaid = data.invoices.filter((i) => i.status === "unpaid" || i.status === "overdue");
  const due = Object.entries(
    unpaid.reduce<Record<string, number>>((acc, i) => {
      acc[i.currency] = (acc[i.currency] ?? 0) + (i.amount ?? 0);
      return acc;
    }, {}),
  );

  return (
    <>
      <h1 className="p-hello home-hello">مرحبًا، {name}</h1>

      {data.customers.map((c) => (
        <div key={c.id} className="p-client">
          <strong>{c.company}</strong>
          <Status label={customerStatus(c.status)[0]} tone={customerStatus(c.status)[1]} />
          {c.services.length ? (
            <span className="p-services">{c.services.map(serviceLabel).join(" · ")}</span>
          ) : null}
        </div>
      ))}
      {!data.linked ? <NotLinked verified={verified} /> : null}

      {adsSummary ? (
        <Suspense fallback={<AdsSnapshotSkeleton />}>
          <AdsSnapshot customerIds={data.customers.map((c) => c.id)} reportHref={reportHref} />
        </Suspense>
      ) : null}

      {data.linked ? (
        <div className="home-stats">
          {stats
            .filter((st) => st.show)
            .map((st) => (
              <Link key={st.key} href={st.href} prefetch={false} className={`home-stat${"alert" in st && st.alert ? " is-alert" : ""}`}>
                <span className="home-stat-ico">
                  <Icon name={st.icon} />
                </span>
                <span className="home-stat-text">
                  <strong className="num">{st.value}</strong>
                  <span>{st.label}</span>
                  {"note" in st ? <small className="home-stat-note">{st.note}</small> : null}
                </span>
              </Link>
            ))}
        </div>
      ) : null}

      <div className="p-grid">
        <Card title="المشاريع" href={href("projects")} hidden={!show("projects")} count={openProjects.length ? String(openProjects.length) : undefined}>
          {openProjects.length ? (
            <ul className="p-mini">
              {openProjects.slice(0, 4).map((p) => (
                <li key={p.id}>
                  <span>{p.name}</span>
                  <Status label={projectStatus(p.status)[0]} tone={projectStatus(p.status)[1]} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{top.length ? "تم تسليم جميع المشاريع." : "ليس لديك أي مشاريع حتى الآن."}</Empty>
          )}
        </Card>

        {report && show("reports") && !adsSummary ? (
          <Card title="تقارير الإعلانات" href={href("deliverables")}>
            <p className="p-meta" style={{ margin: 0 }}>
              أداء حملات {report.name} يومًا بيوم، من شيت الأداء الذي يتابعه فريق كامبين.
            </p>
          </Card>
        ) : null}

        <Card title="الموارد المطلوبة" href={href("resources")} hidden={!show("resources")} count={awaiting.length ? String(awaiting.length) : undefined}>
          {awaiting.length ? (
            <ul className="p-mini">
              {awaiting.slice(0, 4).map((r) => (
                <li key={r.id}>
                  <span>{r.name}</span>
                  {r.due ? <span className="p-meta">{formatDate(r.due)}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>لا يوجد شيء مطلوب منك الآن.</Empty>
          )}
        </Card>

        <Card title="الاجتماعات" href={href("meetings")} hidden={!show("meetings")}>
          {data.meetings.length ? (
            <ul className="p-mini">
              {data.meetings.slice(0, 3).map((m) => (
                <li key={m.id}>
                  <span>{m.name}</span>
                  <span className="p-meta">{formatDate(m.date)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>لا توجد اجتماعات بعد.</Empty>
          )}
        </Card>

        <Card title="الدعم الفني" href={href("support")} hidden={!show("support")}>
          {data.tickets.length ? (
            <ul className="p-mini">
              {data.tickets.slice(0, 3).map((t) => (
                <li key={t.id}>
                  <span>{t.subject}</span>
                  <Status label={TICKET_STATUS[t.status][0]} tone={TICKET_STATUS[t.status][1]} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>لا توجد تذاكر حتى الآن. إذا احتجت أي شيء، افتح تذكرة.</Empty>
          )}
        </Card>

        {!show("deliverables") ? null : (
          <Card
            title="التسليمات"
            href={href("deliverables")}
            count={data.library.length + data.deliverables.length ? String(data.library.length + data.deliverables.length) : undefined}
          >
            {data.library.length ? (
              <>
                {data.library.some((item) => item.cover) ? (
                  <div className="lib-strip" aria-hidden="true">
                    {data.library
                      .filter((item) => item.cover)
                      .slice(0, 4)
                      .map((item) => (
                        // Notion covers are external and short-lived; no next/image.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={item.id} src={item.cover ?? ""} alt="" loading="lazy" />
                      ))}
                  </div>
                ) : null}
                <p className="p-meta" style={{ margin: 0 }}>
                  مكتبة المحتوى: <span className="num">{data.library.length}</span> قطعة، تم تسليم{" "}
                  <span className="num">{data.library.filter((i) => i.stage === "done").length}</span> منها، والباقي
                  في مراحل التنفيذ.
                </p>
              </>
            ) : null}
            {data.deliverables.length ? (
              <ul className="p-mini">
                {data.deliverables.slice(0, 4).map((d) => (
                  <li key={d.id}>
                    <span>{d.name}</span>
                    <Status label={deliverableStatus(d.status)[0]} tone={deliverableStatus(d.status)[1]} />
                  </li>
                ))}
              </ul>
            ) : data.library.length ? null : (
              <Empty>لا توجد تسليمات حتى الآن.</Empty>
            )}
          </Card>
        )}

        {!show("invoices") ? null : (
          <Card title="الفواتير" href={href("invoices")}>
            {data.invoices.length ? (
              <p className="p-figure">
                {due.length ? (
                  due.map(([cur, sum]) => (
                    <span key={cur} className="num">
                      {formatMoney(sum, cur)}
                    </span>
                  ))
                ) : (
                  <span style={{ fontSize: 17 }}>لا توجد مبالغ مستحقة</span>
                )}
              </p>
            ) : (
              <Empty>ليس لديك أي فواتير حتى الآن.</Empty>
            )}
          </Card>
        )}

        {!show("contracts") ? null : (
          <Card title="العقود" href={href("contracts")}>
            {data.contracts.length ? (
              <ul className="p-mini">
                {data.contracts.slice(0, 3).map((c) => (
                  <li key={c.id}>
                    <span>{[contractKind(c.kind), c.name].filter(Boolean).join(": ")}</span>
                    <Status label={contractStatus(c.status)[0]} tone={contractStatus(c.status)[1]} />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>لا توجد عقود حتى الآن.</Empty>
            )}
          </Card>
        )}
      </div>

      {soon.length ? (
        <p className="p-soon-strip">
          <span className="p-soon-badge">قريبًا</span>
          {soon.map((label, i) => (i === 0 ? label : `و${label}`)).join("، ")}.
        </p>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------ projects ---- */

/** `canComment`: the signed-in client; not the team's view or the preview. */
export function ProjectsView({ data, canComment = false }: { data: PortalData; canComment?: boolean }) {
  const { top, children } = tree(data.projects);
  const services = [...new Set(data.customers.flatMap((c) => c.services))];
  return (
    <>
      <PageHead title="المشاريع" lead="مراحل العمل التي ينفذها فريق كامبين معك، وحالة كل مرحلة." />
      {services.length ? (
        <div className="p-chips">
          {services.map((s) => (
            <span key={s} className="p-chip">
              {serviceLabel(s)}
            </span>
          ))}
        </div>
      ) : null}

      <ProjectsTimeline customerIds={data.customers.map((c) => c.id)} />

      {top.length ? (
        <div className="p-list">
          {top.map((p) => {
            const kids = children.get(p.id) ?? [];
            const [label, tone] = projectStatus(p.status);
            return (
              <article key={p.id} className="card p-project">
                <div className="p-row">
                  <div className="p-row-main">
                    <h2>{p.name}</h2>
                    {formatRange(p.start, p.end) ? (
                      <span className="p-meta">{formatRange(p.start, p.end)}</span>
                    ) : null}
                  </div>
                  <div className="p-row-side">
                    <Status label={label} tone={tone} />
                  </div>
                  <ItemComments kind="project" id={p.id} name={p.name} enabled={canComment} />
                </div>
                {kids.length ? (
                  <ul className="p-subs">
                    {kids.map((k) => (
                      <li key={k.id}>
                        <span>{k.name}</span>
                        <Status label={projectStatus(k.status)[0]} tone={projectStatus(k.status)[1]} />
                        <ItemComments kind="project" id={k.id} name={k.name} enabled={canComment} small />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <Empty>ليس لديك أي مشاريع حتى الآن.</Empty>
      )}
    </>
  );
}

/* ----------------------------------------------------------- resources ---- */

/** «لم يسلّم بعد» first what was asked for, then what was sent in part; «سلّمته» first what is in review. */
const RESOURCE_ORDER = ["awaiting from client", "partially delivered", "in reviewing", "client delivered", "fully delivered"];

/**
 * Two lists: «لم يسلّم بعد» (what is still wanted from the client) and
 * «سلّمته» (what they sent: in review, or received). Each row shows what is
 * asked for (Notion's Description column) and the files on it.
 *
 * `canUpload`: the signed-in client with a confirmed, linked address; they
 * can send files, and change what they sent (a change goes back to review).
 * `receive`: the client's KC id, in the team's view of their portal; rows
 * the client sent get «تم الاستلام». The local preview gets neither.
 * `canComment`: the signed-in client can comment on any row.
 */
export function ResourcesView({
  data,
  canUpload = false,
  canComment = false,
  receive,
}: {
  data: PortalData;
  canUpload?: boolean;
  canComment?: boolean;
  receive?: string;
}) {
  const rank = (status: string) => RESOURCE_ORDER.indexOf(status.trim().toLowerCase());
  const sorted = [...data.resources].sort((a, b) => rank(a.status) - rank(b.status));
  const pending = sorted.filter((r) => isPendingResource(r.status));
  const sent = sorted.filter((r) => isSentResource(r.status));
  const rest = sorted.filter((r) => !isPendingResource(r.status) && !isSentResource(r.status));

  const row = (r: PortalData["resources"][number]) => {
    const [label, tone] = resourceStatus(r.status);
    const waiting = isPendingResource(r.status);
    return (
      <ResourceRow
        key={r.id}
        resourceId={r.id}
        canUpload={canUpload && canSendResource(r.status)}
        waiting={waiting}
        title={<h2>{r.name}</h2>}
        description={r.description}
        files={r.files}
        comments={<ItemComments kind="resource" id={r.id} name={r.name} enabled={canComment} />}
        side={
          <>
            {r.due && waiting ? <span className="p-meta">مطلوب قبل {formatDate(r.due)}</span> : null}
            <Status label={label} tone={tone} />
            {receive && canReceiveResource(r.status) ? <ReceiveResource customer={receive} resourceId={r.id} /> : null}
          </>
        }
      />
    );
  };

  return (
    <>
      <PageHead
        title="الموارد المطلوبة"
        lead={
          canUpload
            ? "الملفات والبيانات التي نحتاجها منك لاستكمال العمل. ارفعها هنا وتصل لفريقنا مباشرة، ويمكنك تعديل ما أرسلته في أي وقت."
            : "الملفات والبيانات التي نحتاجها منك لاستكمال العمل، وكل ما استلمناه."
        }
      />

      <h2 className="p-sub">
        لم يسلّم بعد {pending.length ? <span className="num">({pending.length})</span> : null}
      </h2>
      {pending.length ? <div className="p-list">{pending.map(row)}</div> : <Empty>لا يوجد شيء مطلوب منك الآن.</Empty>}

      {sent.length ? (
        <>
          <h2 className="p-sub">
            سلّمته <span className="num">({sent.length})</span>
          </h2>
          <div className="p-list">{sent.map(row)}</div>
        </>
      ) : null}

      {rest.length ? (
        <details className="p-more">
          <summary>
            باقي الطلبات <span className="num">({rest.length})</span>
          </summary>
          <ul className="p-mini">
            {rest.map((r) => (
              <li key={r.id} className="cm-line">
                <span>{r.name}</span>
                <Status label={resourceStatus(r.status)[0]} tone={resourceStatus(r.status)[1]} />
                <ItemComments kind="resource" id={r.id} name={r.name} enabled={canComment} small />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------ meetings ---- */

/**
 * Every meeting is listed; one whose notes are signed off ("Closed & Noted",
 * meetingOpens) opens its page (components/portal/MeetingDetail.tsx) at `href(id)`,
 * where its comments are; any other takes comments here (`canComment`).
 */
export function MeetingsView({
  data,
  href,
  canComment = false,
}: {
  data: PortalData;
  href: (id: string) => string;
  canComment?: boolean;
}) {
  return (
    <>
      <PageHead title="الاجتماعات" lead="اجتماعاتك مع فريق كامبين. افتح أي اجتماع مكتمل لتقرأ محضره." />
      {data.meetings.length ? (
        <div className="p-list">
          {data.meetings.map((m) => {
            const [label, tone] = meetingLabel(m.status, m.date);
            const body = (
              <>
                <div className="p-row-main">
                  <h2>{m.name}</h2>
                  <span className="p-meta">{formatDate(m.date)}</span>
                </div>
                <div className="p-row-side">
                  <Status label={label} tone={tone} />
                  {meetingOpens(m.status) ? (
                    <span className="mt-open" aria-hidden="true">
                      ←
                    </span>
                  ) : null}
                </div>
              </>
            );
            return meetingOpens(m.status) ? (
              <Link key={m.id} href={href(m.id.replace(/-/g, ""))} prefetch={false} className="card p-row mt-row">
                {body}
              </Link>
            ) : (
              <article key={m.id} className="card p-row">
                {body}
                <ItemComments kind="meeting" id={m.id} name={m.name} enabled={canComment} />
              </article>
            );
          })}
        </div>
      ) : (
        <Empty>لا توجد اجتماعات بعد.</Empty>
      )}
    </>
  );
}

/* ------------------------------------------------------------ invoices ---- */

export function InvoicesView({ data }: { data: PortalData }) {
  return (
    <>
      <PageHead title="الفواتير" lead="كل فواتيرك مع كامبين وحالة سدادها." />
      {data.invoices.length ? (
        <div className="p-list">
          {data.invoices.map((i) => (
            <article key={i.id} className="card p-row">
              <div className="p-row-main">
                <h2 className="num" dir="ltr" style={{ textAlign: "right" }}>
                  {i.number}
                </h2>
                <p>{[i.description, i.company].filter(Boolean).join(" · ")}</p>
                <span className="p-meta">
                  صدرت {formatDate(i.issued)}
                  {i.due ? ` · تستحق ${formatDate(i.due)}` : ""}
                </span>
              </div>
              <div className="p-row-side">
                <strong className="num p-amount">{formatMoney(i.amount, i.currency)}</strong>
                <Status label={INVOICE_STATUS[i.status][0]} tone={INVOICE_STATUS[i.status][1]} />
                {i.fileUrl ? (
                  <a href={i.fileUrl} target="_blank" rel="noopener noreferrer" className="p-link">
                    تحميل الفاتورة
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty>ليس لديك أي فواتير حتى الآن.</Empty>
      )}
    </>
  );
}

/* ------------------------------------------------------------- tickets ---- */

export function TicketsList({ tickets }: { tickets: Ticket[] }) {
  return (
    <section className="p-list">
      <h2 className="p-sub">تذاكرك</h2>
      {tickets.length ? (
        tickets.map((t) => (
          <article key={t.id} className="card p-ticket">
            <div className="p-ticket-head">
              <h3>{t.subject}</h3>
              <Status label={TICKET_STATUS[t.status][0]} tone={TICKET_STATUS[t.status][1]} />
            </div>
            <span className="p-meta">{formatDate(t.created)}</span>
            {t.message ? <p className="p-ticket-msg">{t.message}</p> : null}
            {t.reply ? (
              <div className="p-reply">
                <strong>رد فريق كامبين</strong>
                <p>{t.reply}</p>
              </div>
            ) : null}
          </article>
        ))
      ) : (
        <Empty>ليس لديك أي تذاكر حتى الآن.</Empty>
      )}
    </section>
  );
}
