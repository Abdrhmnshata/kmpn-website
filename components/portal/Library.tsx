"use client";

import { useEffect, useRef, useState } from "react";
import type { LibraryMedia, LibraryPiece } from "@/lib/portal/library-media";
import type { LibraryStage } from "@/lib/portal/notion";
import { formatMonth } from "@/lib/portal/format";
import { ItemComments } from "./ItemComments";

/**
 * «مكتبة المحتوى»: the content KMPN makes for the client, grouped by month.
 * A piece with a picture shows it; one without (a script, an idea) shows as
 * a card with the stage it is at. Covers only in the grid (a Drive player per
 * piece would be far too heavy); a piece opens over the page with all its
 * pictures or its videos, and the way it is made with KMPN, step by step.
 */

const FORMAT_LABEL: Record<LibraryPiece["format"], string> = {
  video: "فيديو",
  static: "تصميم",
  carousel: "كاروسيل",
};

const STAGE_LABEL: Record<LibraryStage, string> = {
  idea: "مرحلة الفكرة",
  script: "كتابة السكريبت",
  shoot: "جاهز للتصوير",
  edit: "في المونتاج",
  design: "في التصميم",
  review: "جاهز للمراجعة",
  done: "تم التسليم",
  paused: "متوقف مؤقتًا",
};

/** How KMPN makes it, and which step each stage sits on. */
const JOURNEY: Record<LibraryPiece["format"], { steps: string[]; at: Partial<Record<LibraryStage, number>> }> = {
  video: {
    steps: ["الفكرة", "السكريبت", "التصوير", "المونتاج", "النسخة النهائية"],
    at: { idea: 0, script: 1, shoot: 2, edit: 3, review: 3, done: 5 },
  },
  static: {
    steps: ["الفكرة", "الكوبي", "التصميم", "النسخة النهائية"],
    at: { idea: 0, script: 1, edit: 2, design: 2, review: 2, done: 4 },
  },
  carousel: {
    steps: ["الفكرة", "الكوبي", "التصميم", "النسخة النهائية"],
    at: { idea: 0, script: 1, edit: 2, design: 2, review: 2, done: 4 },
  },
};

type Filter = "all" | "done" | "progress" | LibraryPiece["format"];

const monthLabel = (key: string | null) => (key ? formatMonth(`${key}-01T12:00:00`) : "بدون شهر");

/** "22 صورة", when a piece holds more than one. */
function countOf(item: LibraryPiece) {
  const n = item.media.length;
  if (n < 2) return null;
  const video = item.media.every((m) => m.kind === "video");
  if (n === 2) return video ? "نسختان" : "صورتان";
  return `${n} ${video ? (n < 11 ? "نسخ" : "نسخة") : n < 11 ? "صور" : "صورة"}`;
}

/** Steps done before the current one; -1 when paused (no step is current). */
const stepOf = (item: LibraryPiece) => JOURNEY[item.format].at[item.stage] ?? -1;

function Progress({ item }: { item: LibraryPiece }) {
  const { steps } = JOURNEY[item.format];
  const at = stepOf(item);
  return (
    <span className="lib-progress" aria-hidden="true">
      {steps.map((s, i) => (
        <i key={s} className={i < at ? "is-done" : i === at ? "is-now" : undefined} />
      ))}
    </span>
  );
}

export function LibraryGrid({ items, canComment = false }: { items: LibraryPiece[]; canComment?: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  // How many of a piece's covers failed to load: the next one is tried, then the card goes without.
  const [failed, setFailed] = useState<Record<string, number>>({});

  const done = items.filter((i) => i.stage === "done");
  const formats = (["video", "static", "carousel"] as const).filter((f) => items.some((i) => i.format === f));
  const choices: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "الكل", count: items.length },
    ...(done.length && done.length < items.length
      ? [
          { key: "done" as const, label: "تم التسليم", count: done.length },
          { key: "progress" as const, label: "قيد التنفيذ", count: items.length - done.length },
        ]
      : []),
    ...(formats.length > 1
      ? formats.map((f) => ({
          key: f,
          label: f === "static" ? "تصميمات" : f === "video" ? "فيديوهات" : FORMAT_LABEL[f],
          count: items.filter((i) => i.format === f).length,
        }))
      : []),
  ];
  const list = items.filter((i) =>
    filter === "all"
      ? true
      : filter === "done"
        ? i.stage === "done"
        : filter === "progress"
          ? i.stage !== "done"
          : i.format === filter,
  );
  const months = new Map<string, LibraryPiece[]>();
  for (const item of list) {
    const key = item.month ?? "";
    months.set(key, [...(months.get(key) ?? []), item]);
  }
  const open = items.find((i) => i.id === openId) ?? null;

  return (
    <div className="lib">
      {choices.length > 1 ? (
        <div className="work-chips lib-filters" role="group" aria-label="تصفية المحتوى">
          {choices.map((c) => (
            <button
              key={c.key}
              type="button"
              className="work-chip"
              aria-pressed={filter === c.key}
              onClick={() => setFilter(c.key)}
            >
              {c.label} <span className="work-chip-count num">{c.count}</span>
            </button>
          ))}
        </div>
      ) : null}

      {[...months.entries()].map(([month, pieces]) => (
        <section key={month || "none"} className="lib-month">
          <h3 className="lib-month-head">
            {monthLabel(month || null)} <span className="p-meta num">{pieces.length}</span>
          </h3>
          <ul className="lib-grid">
            {pieces.map((item) => {
              const src = item.covers[failed[item.id] ?? 0] ?? null;
              return (
                <li key={item.id}>
                  <button type="button" className="lib-card" onClick={() => setOpenId(item.id)}>
                    {src ? (
                      <>
                        <span className={`lib-cover lib-cover-${item.format}`}>
                          {/* Notion and Drive covers are external and short-lived; no next/image. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            key={src}
                            src={src}
                            alt=""
                            loading="lazy"
                            className={item.aspect === "16:9" ? undefined : "lib-img-fill"}
                            onError={() => setFailed((f) => ({ ...f, [item.id]: (f[item.id] ?? 0) + 1 }))}
                          />
                          {item.format === "video" && item.stage === "done" ? (
                            <span className="lib-play" aria-hidden="true" />
                          ) : null}
                          {item.live ? <span className="lib-live">نشط الآن</span> : null}
                          {item.duration ? <span className="lib-dur num">{item.duration}</span> : null}
                        </span>
                        <span className="lib-name">{item.name}</span>
                      </>
                    ) : (
                      <span className={`lib-cover lib-cover-text lib-at-${item.stage}`}>
                        <span className="lib-stage-chip">{STAGE_LABEL[item.stage]}</span>
                        <span className="lib-text-title">{item.name}</span>
                        <Progress item={item} />
                      </span>
                    )}
                    <span className="lib-meta">
                      {[src ? STAGE_LABEL[item.stage] : null, FORMAT_LABEL[item.format], countOf(item), item.angle]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <PieceDialog item={open} canComment={canComment} onClose={() => setOpenId(null)} />
    </div>
  );
}

/** An image that moves on to its next address when one fails. */
function Picture({ srcs, alt, lazy, onNone }: { srcs: string[]; alt: string; lazy?: boolean; onNone?: () => void }) {
  const [at, setAt] = useState(0);
  const src = srcs[at];
  if (!src) return null;
  return (
    // Notion and Drive pictures are external and short-lived; no next/image.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={src}
      src={src}
      alt={alt}
      loading={lazy ? "lazy" : undefined}
      onError={() => {
        if (at + 1 >= srcs.length) onNone?.();
        setAt(at + 1);
      }}
    />
  );
}

/** What the piece is: its pictures or videos one at a time, with the rest in a strip under it. */
function Stage({ item }: { item: LibraryPiece }) {
  const [at, setAt] = useState(0);
  const [gone, setGone] = useState<Record<number, true>>({});
  const strip = useRef<HTMLDivElement>(null);
  const many = item.media.length > 1;
  const now: LibraryMedia | undefined = item.media[at];
  const go = (to: number) => setAt((to + item.media.length) % item.media.length);

  useEffect(() => {
    const line = strip.current;
    const on = line?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!line || !on) return;
    const l = line.getBoundingClientRect();
    const t = on.getBoundingClientRect();
    line.scrollBy({ left: t.left + t.width / 2 - (l.left + l.width / 2), behavior: "smooth" });
  }, [at]);

  useEffect(() => {
    if (!many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("textarea, input")) return;
      // The page reads from the right: left goes forward.
      if (e.key === "ArrowLeft") setAt((n) => (n + 1) % item.media.length);
      if (e.key === "ArrowRight") setAt((n) => (n - 1 + item.media.length) % item.media.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [many, item.media.length]);

  if (!now) {
    return (
      <div className="lib-stage lib-stage-text">
        <div className={`lib-script lib-at-${item.stage}`}>
          <span className="lib-stage-chip">{STAGE_LABEL[item.stage]}</span>
          <strong>{item.name}</strong>
          <Progress item={item} />
        </div>
      </div>
    );
  }

  return (
    <div className={`lib-stage lib-stage-${now.player ? "video" : "static"}${many ? " lib-stage-many" : ""}`}>
      <div key={at} className="lib-now">
        {now.player ? (
          <iframe src={now.player} title={item.name} allow="autoplay; fullscreen" allowFullScreen />
        ) : gone[at] ? (
          <p className="lib-gone">تعذّر عرض هذه الصورة هنا. افتحها من رابط الملفات.</p>
        ) : (
          <Picture
            srcs={now.full}
            alt={many ? `${item.name}، ${at + 1} من ${item.media.length}` : item.name}
            onNone={() => setGone((g) => ({ ...g, [at]: true }))}
          />
        )}
      </div>
      {many ? (
        <>
          <button type="button" className="lib-turn is-prev" onClick={() => go(at - 1)} aria-label="السابق">
            ›
          </button>
          <button type="button" className="lib-turn is-next" onClick={() => go(at + 1)} aria-label="التالي">
            ‹
          </button>
          <div ref={strip} className="lib-strip-all">
            {item.media.map((m, i) => (
              <button
                key={i}
                type="button"
                className="lib-thumb"
                aria-current={i === at}
                aria-label={`${m.kind === "video" ? "نسخة" : "صورة"} ${i + 1}`}
                onClick={() => setAt(i)}
              >
                <span className="num">{i + 1}</span>
                <Picture srcs={m.thumbs} alt="" lazy />
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function PieceDialog({ item, canComment, onClose }: { item: LibraryPiece | null; canComment: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (item && !dialog.open) dialog.showModal();
    if (!item && dialog.open) dialog.close();
    setCopied(false);
  }, [item]);

  const copy = async () => {
    if (!item?.caption) return;
    try {
      await navigator.clipboard.writeText(item.caption);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const player = item?.media.some((m) => m.player) ?? false;
  const journey = item ? JOURNEY[item.format] : null;
  const at = item ? stepOf(item) : -1;
  // Drive's own link, unless the piece already lists it among its links.
  const links = item
    ? [
        ...item.links,
        ...(item.url && !item.links.some((l) => l.url === item.url) ? [{ label: "افتح في درايف", url: item.url }] : []),
      ]
    : [];

  return (
    <dialog
      ref={ref}
      className="lib-dialog"
      aria-label={item?.name ?? "قطعة محتوى"}
      onClose={onClose}
      onClick={(e) => {
        // A click on the dimmed backdrop (the dialog itself, outside its box) closes it.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {item && journey ? (
        <div className="lib-dialog-box">
          <button type="button" className="lib-close" onClick={onClose} aria-label="إغلاق">
            ×
          </button>
          <Stage key={item.id} item={item} />

          <div className="lib-info">
            <div className="lib-tags">
              <span className="lib-tag">{FORMAT_LABEL[item.format]}</span>
              <span className={`lib-tag lib-tag-${item.stage}`}>{STAGE_LABEL[item.stage]}</span>
              {item.aspect ? <span className="lib-tag num">{item.aspect}</span> : null}
              {item.duration ? <span className="lib-tag num">{item.duration}</span> : null}
              {item.live ? <span className="lib-tag lib-tag-live">نشط في الإعلانات الآن</span> : null}
            </div>
            <h2>{item.name}</h2>
            <p className="p-meta">
              {[monthLabel(item.month), item.platforms.join("، ")].filter(Boolean).join(" · ")}
            </p>

            {item.angle ? (
              <div className="lib-field">
                <strong>الفكرة</strong>
                <p>{item.angle}</p>
              </div>
            ) : null}

            <div className="lib-field">
              <strong>رحلة القطعة مع كامبين</strong>
              <ol className="lib-journey">
                {journey.steps.map((step, i) => (
                  <li key={step} className={i < at ? "is-done" : i === at ? "is-now" : "is-todo"}>
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            {item.caption ? (
              <div className="lib-field">
                <strong>الكابشن</strong>
                <p className="lib-caption">{item.caption}</p>
                <button type="button" className="p-link lib-copy" onClick={copy}>
                  {copied ? "تم النسخ ✓" : "انسخ الكابشن"}
                </button>
              </div>
            ) : null}

            {links.length || item.driveId ? (
              <div className="lib-actions">
                {links.map((l, i) => (
                  <a
                    key={l.url}
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={i === 0 ? "btn-primary lib-btn" : "btn-outline lib-btn"}
                  >
                    {l.label}
                  </a>
                ))}
                {item.driveId && item.stage === "done" ? (
                  <a
                    href={`https://drive.google.com/uc?export=download&id=${item.driveId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-outline lib-btn"
                  >
                    تحميل
                  </a>
                ) : null}
              </div>
            ) : null}
            {player ? <p className="p-meta lib-hint">إذا لم يعمل الفيديو هنا، افتحه من درايف.</p> : null}
            <ItemComments key={item.id} kind="library" id={item.id} name={item.name} enabled={canComment} />
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
