import { Suspense } from "react";
import Link from "next/link";
import type { Contract, Deliverable, DeliverableFile, EditThread, PortalData } from "@/lib/portal/notion";
import {
  DELIVERABLE_TYPES,
  contractKind,
  contractStatus,
  deliverableStatus,
  deliverableType,
  formatDate,
  formatMonth,
  hasType,
} from "@/lib/portal/format";
import { Empty, PageHead, Status } from "./Bits";
import { ItemComments } from "./ItemComments";
import { withMedia } from "@/lib/portal/library-media";
import { LibraryGrid } from "./Library";

/**
 * Portal V1 sections (Notion page "Sign Up System"): deliverables with their
 * comments and contracts, plus the «قريبًا» screen for the V2 sections.
 */

/* ------------------------------------------------------------ previews ---- */

/** At most this many embedded previews per deliverable; the rest are links. */
const MAX_FRAMES = 2;

function FilePreview({ file }: { file: DeliverableFile }) {
  if (file.kind === "image" && file.preview) {
    return (
      <a href={file.url} target="_blank" rel="noopener noreferrer" className="d-media d-media-img">
        {/* Notion and Drive URLs are external and short-lived; no next/image. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={file.preview} alt={file.name} loading="lazy" />
      </a>
    );
  }
  if (file.kind === "video" && file.preview) {
    return <video className="d-media" src={file.preview} controls preload="metadata" />;
  }
  if ((file.kind === "drive" || file.kind === "folder") && file.preview) {
    return (
      <iframe
        className={file.kind === "folder" ? "d-media d-media-folder" : "d-media"}
        src={file.preview}
        title={file.name}
        loading="lazy"
        allow="autoplay; fullscreen"
        allowFullScreen
      />
    );
  }
  return null;
}

export function Files({ files }: { files: DeliverableFile[] }) {
  if (!files.length) return null;
  let frames = 0;
  const shown = files.filter((f) => {
    if (!f.preview) return false;
    if (f.kind === "drive" || f.kind === "folder") return frames++ < MAX_FRAMES;
    return true;
  });
  return (
    <>
      {shown.length ? (
        <div className={shown.length > 1 ? "d-gallery" : "d-gallery d-gallery-one"}>
          {shown.map((f) => (
            <FilePreview key={f.url} file={f} />
          ))}
        </div>
      ) : null}
      <ul className="d-files">
        {files.map((f) => (
          <li key={f.url}>
            <a href={f.url} target="_blank" rel="noopener noreferrer" className="p-link">
              {f.kind === "folder" ? "فتح المجلد" : "فتح الملف"}
            </a>
            <span className="p-meta" dir="auto">
              {f.name.length > 60 ? `${f.name.slice(0, 57)}…` : f.name}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function DeliverableCard({
  d,
  threads,
  canRequest,
}: {
  d: Deliverable;
  /** Missing when they could not be read just now: the box then reads them itself. */
  threads?: EditThread[];
  canRequest: boolean;
}) {
  const [label, tone] = deliverableStatus(d.status);
  return (
    <article className="card d-card">
      <div className="d-card-head">
        <div className="d-card-title">
          <h3>{d.name}</h3>
          <div className="d-card-meta">
            {d.types.map((t) => (
              <span key={t} className="p-chip">
                {deliverableType(t)}
              </span>
            ))}
            {d.date ? <span className="p-meta">{formatDate(d.date)}</span> : null}
          </div>
        </div>
        <Status label={label} tone={tone} />
      </div>
      {d.note ? (
        <p className="g-note" dir="auto">
          {d.note}
        </p>
      ) : null}
      <Files files={d.files} />
      <ItemComments kind="deliverable" id={d.id} name={d.name} enabled={canRequest} initial={threads} />
    </article>
  );
}

/* -------------------------------------------------------- deliverables ---- */

const LIBRARY = "Creative library";

const SHEETS = "Sheets";

export const isSheet = (d: Deliverable) => hasType(d.types, SHEETS);

/** Guides (./Guides.tsx) and sheets (SheetsView) have a tab of their own. */
const CHIPS = DELIVERABLE_TYPES.filter((t) => t.key !== "Guidelines" && t.key !== SHEETS);

/** «الشيتات»: deliverables of the type "Sheets", newest first, a tab of their own in «التسليمات». */
export function SheetsView({
  sheets,
  threads,
  canRequest,
}: {
  sheets: Deliverable[];
  threads: Record<string, EditThread[]>;
  canRequest: boolean;
}) {
  return (
    <div className="sh-list">
      {sheets.map((d) => (
        <DeliverableCard key={d.id} d={d} threads={threads[d.id]} canRequest={canRequest} />
      ))}
    </div>
  );
}

/** The library with its pictures, which some pieces keep in a Drive folder. */
async function Library({ items, canComment }: { items: PortalData["library"]; canComment: boolean }) {
  return <LibraryGrid items={await withMedia(items)} canComment={canComment} />;
}

export function DeliverablesView({
  deliverables,
  library,
  threads,
  type,
  hrefFor,
  canRequest,
}: {
  deliverables: Deliverable[];
  /**
   * The content library («مكتبة المحتوى») is its own Notion database; it fills the
   * "Creative library" chip, beside any older deliverables of that type.
   */
  library: PortalData["library"];
  threads: Record<string, EditThread[]>;
  type?: string;
  hrefFor: (type: string | null) => string;
  canRequest: boolean;
}) {
  const active = CHIPS.find((t) => t.key.toLowerCase() === type?.toLowerCase())?.key ?? null;
  const count = (key: string) =>
    deliverables.filter((d) => d.types.includes(key)).length + (key === LIBRARY ? library.length : 0);
  const list = active ? deliverables.filter((d) => d.types.includes(active)) : deliverables;
  const showLibrary = library.length > 0 && (active === null || active === LIBRARY);

  // Newest month first; rows are already newest first.
  const months = new Map<string, Deliverable[]>();
  for (const d of list) {
    const m = formatMonth(d.date);
    months.set(m, [...(months.get(m) ?? []), d]);
  }

  return (
    <>
      {/* The page head and tabs are «التسليمات»'s (./Deliveries.tsx). Only the library so far: its own filters are enough. */}
      {deliverables.length || !library.length ? (
        <div className="work-chips">
          <Link href={hrefFor(null)} className="work-chip" aria-current={active ? undefined : "page"}>
            الكل <span className="work-chip-count num">{deliverables.length + library.length}</span>
          </Link>
          {CHIPS.map((t) => (
            <Link
              key={t.key}
              href={hrefFor(t.key)}
              className="work-chip"
              aria-current={active === t.key ? "page" : undefined}
            >
              {t.label} <span className="work-chip-count num">{count(t.key)}</span>
            </Link>
          ))}
        </div>
      ) : null}

      {showLibrary ? (
        <section className="lib-section">
          {list.length ? <h2 className="p-sub">مكتبة المحتوى</h2> : null}
          <Suspense fallback={<div className="lib-waiting" aria-hidden="true" />}>
            <Library items={library} canComment={canRequest} />
          </Suspense>
        </section>
      ) : null}

      {list.length ? (
        <>
          {showLibrary ? <h2 className="p-sub">تسليمات أخرى</h2> : null}
          {[...months.entries()].map(([month, items]) => (
            <section key={month} className="d-month">
              <h2 className="p-sub">{month}</h2>
              <div className="p-list">
                {items.map((d) => (
                  <DeliverableCard key={d.id} d={d} threads={threads[d.id]} canRequest={canRequest} />
                ))}
              </div>
            </section>
          ))}
        </>
      ) : showLibrary ? null : (
        <Empty>لا توجد تسليمات {active ? "في هذا القسم" : ""} حتى الآن.</Empty>
      )}
    </>
  );
}

/* ----------------------------------------------------------- contracts ---- */

function ContractRow({ c }: { c: Contract }) {
  const [label, tone] = contractStatus(c.status);
  return (
    <article className="card p-row">
      <div className="p-row-main">
        <h2>{c.name}</h2>
        <span className="p-meta">
          {[contractKind(c.kind), c.due ? formatDate(c.due) : ""].filter(Boolean).join(" · ")}
        </span>
      </div>
      <div className="p-row-side">
        <Status label={label} tone={tone} />
        {c.files.map((f) => (
          <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className="p-link">
            تحميل {c.files.length > 1 ? f.name : "الملف"}
          </a>
        ))}
      </div>
    </article>
  );
}

export function ContractsView({ data }: { data: PortalData }) {
  return (
    <>
      <PageHead title="العقود" lead="عقودك وعروض الأسعار مع كامبين." />
      {data.contracts.length ? (
        <div className="p-list">
          {data.contracts.map((c) => (
            <ContractRow key={c.id} c={c} />
          ))}
        </div>
      ) : (
        <Empty>لا توجد عقود أو عروض حتى الآن.</Empty>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- soon ---- */

export function ComingSoon({ title, children }: { title?: string; children?: React.ReactNode }) {
  return (
    <>
      {title ? <PageHead title={title} /> : null}
      <div className="card p-card p-soon">
        <span className="p-soon-badge">قريبًا</span>
        <p>{children ?? "هذا القسم قادم في النسخة القادمة من بوابة العملاء."}</p>
      </div>
    </>
  );
}
