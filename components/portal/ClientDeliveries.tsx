import {
  deliveriesFor,
  deliveryLink,
  readTimeline,
  type ClientDelivery,
  type DeliveryComment,
  type StageStatus,
  type TimelineStage,
} from "@/lib/portal/client-deliveries";
import { formatDate, isDoneProject, isRunningProject } from "@/lib/portal/format";
import type { EditThread, Project } from "@/lib/portal/notion";
import { CommentThreads } from "./CommentThreads";
import { DeliveryCommentForm } from "./DeliveryCommentForm";
import { SiteFrame } from "./SiteFrame";
import { Status } from "./Bits";

/**
 * One tab of «التسليمات» made of deliverables from
 * lib/portal/client-deliveries.ts: each one a card with its own view (a
 * timeline, ready files, a site in a frame) and its comment thread.
 */
export async function ClientDeliveries({
  items,
  comments,
  threads,
  canComment,
}: {
  items: ClientDelivery[];
  /** Comments kept as support tickets, by the deliverable's key. */
  comments: Record<string, DeliveryComment[]>;
  /** Comments on the deliverables' own Notion pages, by page id. */
  threads: Record<string, EditThread[]>;
  canComment: boolean;
}) {
  const timelines = new Map(
    await Promise.all(
      items.map(async (i) => [i.key, i.kind === "timeline" ? await readTimeline(i.dataSource).catch(() => null) : null] as const),
    ),
  );
  return (
    <div className="cd-list">
      {items.map((item) => (
        <article key={item.key} className="card cd-item">
          <header className="cd-head">
            <div className="cd-title">
              <h2>{item.title}</h2>
              {item.badge ? <span className="cd-badge">{item.badge}</span> : null}
            </div>
            <p>{item.lead}</p>
            {item.date ? <span className="cd-date">تاريخ التسليم: {formatDate(item.date)}</span> : null}
          </header>
          {item.kind === "timeline" ? (
            <Timeline stages={timelines.get(item.key) ?? null} />
          ) : item.kind === "files" ? (
            <Files item={item} />
          ) : (
            <Site item={item} />
          )}
          <Comments
            item={item}
            threads={byDate([...(comments[item.key] ?? []).map(ticketThread), ...((item.page && threads[item.page]) || [])])}
            canComment={canComment}
          />
        </article>
      ))}
    </div>
  );
}

/**
 * The plan's timeline on «المشاريع», under the projects, for a client whose
 * deliverables include one. Nothing for anyone else. It draws `stages`, the
 * page's own projects, so a bar never disagrees with the project above it.
 * The chart only: the projects are the stages' details.
 */
export function ProjectsTimeline({ customerIds, stages }: { customerIds: string[]; stages: Project[] }) {
  const item = deliveriesFor(customerIds).find((d) => d.kind === "timeline");
  if (item?.kind !== "timeline" || !stages.some((p) => p.start)) return null;
  return (
    <section className="card cd-item" aria-labelledby="projects-timeline">
      <header className="cd-head">
        <div className="cd-title">
          <h2 id="projects-timeline">الخطة الزمنية</h2>
        </div>
        <p>{item.lead}</p>
      </header>
      <Timeline stages={stages.map(toStage).sort(byStart)} details={false} />
    </section>
  );
}

/** A project as a stage of the chart. */
function toStage(p: Project): TimelineStage {
  const status: StageStatus = isDoneProject(p.status) ? "done" : isRunningProject(p.status) ? "doing" : "todo";
  return {
    id: p.id,
    name: p.name,
    status,
    start: p.start,
    end: p.end,
    // Under way or ahead with no end date yet: it runs on (isOpen).
    duration: p.end || status === "done" ? "" : OPEN_ENDED,
    scope: [],
    needs: [],
    blocking: false,
    waitingOn: "",
  };
}

/** By first day; what has no date yet comes last. */
const byStart = (a: TimelineStage, b: TimelineStage) => (a.start ?? "9").localeCompare(b.start ?? "9");

/* ------------------------------------------------------------- sites ---- */

function Site({ item }: { item: Extract<ClientDelivery, { kind: "site" }> }) {
  const src = item.url ?? deliveryLink(item.key, item.entry ?? "index.html");
  if (!src) return <p className="cd-muted">الصفحة غير متاحة الآن.</p>;
  return <SiteFrame src={src} label={item.label} title={item.title} />;
}

/* ------------------------------------------------------------- files ---- */

function Files({ item }: { item: Extract<ClientDelivery, { kind: "files" }> }) {
  const pdf = item.options.find((o) => o.file?.type === "pdf")?.file;
  const pdfLink = pdf ? deliveryLink(item.key, pdf.path) : null;

  return (
    <div className="cd-files">
      <div className="cd-options">
        {item.options.map((o) => {
          const href = o.href ?? (o.file ? deliveryLink(item.key, o.file.path) : null);
          return (
            <div key={o.label} className="cd-option">
              <span className="cd-option-icon" aria-hidden="true">
                {o.file ? (
                  <svg viewBox="0 0 24 24">
                    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                    <path d="M14 3v5h5M9 13h6M9 17h4" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24">
                    <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
                    <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
                  </svg>
                )}
              </span>
              <div className="cd-option-body">
                {item.options.length > 1 ? <span className="cd-option-label">{o.label}</span> : null}
                <h3>{o.title}</h3>
                <p>{o.text}</p>
              </div>
              {href ? (
                <a
                  href={href}
                  className={o.file ? "btn-outline cd-option-btn" : "btn-primary cd-option-btn"}
                  {...(o.file ? { download: o.file.name } : { target: "_blank", rel: "noopener" })}
                >
                  {o.action}
                </a>
              ) : null}
            </div>
          );
        })}
      </div>
      {pdfLink ? (
        <div className="cd-pdf">
          <div className="cd-pdf-bar">
            <span>معاينة ملف PDF</span>
            <a href={pdfLink} target="_blank" rel="noopener" className="sf-open">
              افتحه في صفحة جديدة
            </a>
          </div>
          <iframe src={`${pdfLink}#view=FitH&navpanes=0`} title={`${item.title} (PDF)`} className="cd-pdf-frame" loading="lazy" />
        </div>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------- timeline ---- */

const STAGE: Record<StageStatus, [string, string]> = {
  todo: ["لم تبدأ", "off"],
  doing: ["جارية", "warn"],
  done: ["مكتملة", "ok"],
};

const NEEDS: Record<string, string> = {
  "case studies": "دراسات حالة",
  testimonials: "آراء العملاء",
  team: "معلومات الفريق",
  semrush: "اشتراك SemRush",
};

/** "45 days" → "45 يومًا", "Up to situation" → "حسب سير العمل". */
function duration(raw: string) {
  const days = /^(\d+)\s*days?$/i.exec(raw.trim());
  if (days) {
    const n = Number(days[1]);
    return n === 1 ? "يوم واحد" : n === 2 ? "يومان" : n <= 10 ? `${n} أيام` : `${n} يومًا`;
  }
  if (/situation/i.test(raw)) return "حسب سير العمل";
  return raw;
}

const SHORT = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long" });
const MONTH = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { month: "long", year: "numeric" });
const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const DAY = 864e5;

/** The "Duration" of a stage with no end date set. */
const OPEN_ENDED = "Up to situation";

/** An open stage ("حسب سير العمل") runs on to the chart's end; any other single date is a point. */
const isOpen = (s: TimelineStage) => !s.end && /situation/i.test(s.duration);

function when(s: TimelineStage) {
  if (!s.start) return "لم يُحدَّد موعد بعد";
  const from = SHORT.format(day(s.start));
  if (s.end) return `${from} ← ${SHORT.format(day(s.end))}`;
  return isOpen(s) ? `من ${from}` : from;
}

/** The chart, then (unless `details` is false) a card per stage. */
function Timeline({ stages, details = true }: { stages: TimelineStage[] | null; details?: boolean }) {
  if (!stages) return <p className="cd-muted">تعذّر تحميل الخطة الزمنية الآن. حاول بعد قليل.</p>;
  if (!stages.length) return <p className="cd-muted">لم تُضف مراحل للخطة بعد.</p>;

  const dated = stages.filter((s) => s.start);
  const first = Math.min(...dated.map((s) => day(s.start!)));
  const last = Math.max(...dated.map((s) => day(s.end ?? s.start!)));
  // Whole months on the axis, from the first stage's month to the last one's.
  const from = new Date(first);
  from.setUTCDate(1);
  const to = new Date(last);
  to.setUTCMonth(to.getUTCMonth() + 1, 1);
  const start = from.getTime();
  const span = to.getTime() - start;
  const pct = (t: number) => Math.max(0, Math.min(100, ((t - start) / span) * 100));
  const pos = (t: number) => `${pct(t)}%`;
  /** A bar from the stage's first day to the end of its last (an open stage: to the chart's end). */
  const bar = (s: TimelineStage) => {
    const a = pct(day(s.start!));
    const b = s.end ? pct(day(s.end) + DAY) : 100;
    return { insetInlineStart: `${a}%`, width: `${Math.max(b - a, 1)}%` };
  };
  const months: number[] = [];
  for (const m = new Date(start); m.getTime() < to.getTime(); m.setUTCMonth(m.getUTCMonth() + 1)) months.push(m.getTime());
  const today = Date.now();
  const showToday = today >= start && today <= start + span;

  const count = (s: StageStatus) => stages.filter((x) => x.status === s).length;
  const overall = dated.length
    ? `${formatDate(new Date(first).toISOString())} ← ${formatDate(new Date(last).toISOString())}`
    : "";

  return (
    <div className="tl">
      <div className="tl-sum">
        <span>
          <b className="num">{stages.length}</b> مراحل
        </span>
        <span>
          <b className="num">{count("doing")}</b> جارية
        </span>
        <span>
          <b className="num">{count("done")}</b> مكتملة
        </span>
        {overall ? <span className="tl-sum-range">{overall}</span> : null}
      </div>

      <div className="tl-scroll">
        <div className="tl-chart">
          <div className="tl-row tl-axis" aria-hidden="true">
            <span className="tl-name" />
            <div className="tl-track">
              {months.map((m) => (
                <span key={m} className="tl-month" style={{ insetInlineStart: pos(m) }}>
                  {MONTH.format(m)}
                </span>
              ))}
            </div>
          </div>
          {stages.map((s, i) => (
            <div key={s.id} className="tl-row" data-status={s.status}>
              <div className="tl-name">
                <span className="tl-num num">{i + 1}</span>
                <span className="tl-name-text">
                  <b>
                    <bdi>{s.name}</bdi>
                  </b>
                  <small>{when(s)}</small>
                </span>
              </div>
              <div className="tl-track">
                {months.map((m) => (
                  <span key={m} className="tl-grid" style={{ insetInlineStart: pos(m) }} aria-hidden="true" />
                ))}
                {showToday ? <span className="tl-today" style={{ insetInlineStart: pos(today) }} aria-hidden="true" /> : null}
                {!s.start ? (
                  <span className="tl-none">بدون موعد بعد</span>
                ) : s.end || isOpen(s) ? (
                  <span className={`tl-bar${isOpen(s) ? " is-open" : ""}`} style={bar(s)} title={when(s)} />
                ) : (
                  <span className="tl-point" style={{ insetInlineStart: pos(day(s.start)) }} title={when(s)} />
                )}
              </div>
            </div>
          ))}
          {showToday ? (
            <div className="tl-row tl-today-row" aria-hidden="true">
              <span className="tl-name" />
              <div className="tl-track">
                <span className="tl-today-label" style={{ insetInlineStart: pos(today) }}>
                  اليوم
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {details ? <StageDetails stages={stages} /> : null}
    </div>
  );
}

/** A card per stage, under the chart: its dates, scope and what it waits on. */
function StageDetails({ stages }: { stages: TimelineStage[] }) {
  return (
    <>
      <h3 className="tl-list-title">تفاصيل المراحل</h3>
      <ol className="tl-list">
        {stages.map((s, i) => {
          const [label, tone] = STAGE[s.status];
          return (
            <li key={s.id} className="tl-stage">
              <div className="tl-stage-head">
                <span className="tl-num num">{i + 1}</span>
                <b>
                  <bdi>{s.name}</bdi>
                </b>
                <Status label={label} tone={tone} />
              </div>
              <dl className="tl-facts">
                <div>
                  <dt>الموعد</dt>
                  <dd>{when(s)}</dd>
                </div>
                {s.duration ? (
                  <div>
                    <dt>المدة</dt>
                    <dd>{duration(s.duration)}</dd>
                  </div>
                ) : null}
              </dl>
              {s.scope.length ? (
                <ul className="tl-chips" aria-label="نطاق العمل">
                  {s.scope.map((x) => (
                    <li key={x}>
                      <bdi>{x}</bdi>
                    </li>
                  ))}
                </ul>
              ) : null}
              {s.needs.length || s.blocking || s.waitingOn ? (
                <div className="tl-notes">
                  {s.needs.length ? (
                    <span>
                      الموارد المطلوبة: {s.needs.map((n) => NEEDS[n.toLowerCase()] ?? n).join("، ")}
                    </span>
                  ) : null}
                  {s.waitingOn ? (
                    <span>
                      بانتظار: <bdi>{s.waitingOn}</bdi>
                    </span>
                  ) : null}
                  {s.blocking ? <span className="tl-blocking">تتوقف عليها المرحلة التالية</span> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </>
  );
}

/* ---------------------------------------------------------- comments ---- */

const PLACEHOLDER: Record<ClientDelivery["kind"], string> = {
  timeline: "سؤال عن موعد أو مرحلة؟ اكتبه هنا.",
  files: "ملاحظاتك على الملف: صفحة معيّنة، نص، صورة…",
  site: "ملاحظاتك على الصفحة: قسم معيّن، نص، زر، شكلها على الموبايل…",
};

/** A comment kept as a support ticket, as a thread: the message, then the team's Reply. */
const ticketThread = (c: DeliveryComment): EditThread => ({
  id: c.id,
  messages: [
    { fromClient: true, text: c.message, created: c.created },
    ...(c.reply ? [{ fromClient: false, text: c.reply, created: "" }] : []),
  ],
});

/** Oldest first; the Notion ones come newest first, and only to the minute. */
const byDate = (threads: EditThread[]) =>
  threads.reverse().sort((a, b) => a.messages[0].created.localeCompare(b.messages[0].created));

function Comments({
  item,
  threads,
  canComment,
}: {
  item: ClientDelivery;
  threads: EditThread[];
  canComment: boolean;
}) {
  return (
    <section className="cd-comments" aria-label={`التعليقات على ${item.title}`}>
      <h3>
        التعليقات {threads.length ? <span className="num cd-count">{threads.length}</span> : null}
      </h3>
      {threads.length ? (
        <CommentThreads threads={threads} />
      ) : (
        <p className="cd-muted">لا توجد تعليقات بعد. أي ملاحظة تكتبها تصل لفريق كامبين مباشرة، ويظهر ردهم هنا.</p>
      )}
      <DeliveryCommentForm deliveryKey={item.key} placeholder={PLACEHOLDER[item.kind]} enabled={canComment} />
    </section>
  );
}
