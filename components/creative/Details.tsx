"use client";

import { useEffect, useRef, useState } from "react";
import { Status } from "@/components/portal/Bits";
import type { Creative } from "@/lib/creative/report";
import type { DayTotals, Format } from "@/lib/creative/types";
import { VERDICT, fmt, fmtDay, moneyUnit, rates, type Bar } from "@/lib/creative/verdict";
import { DayChart } from "./DayChart";
import { Delta } from "./Delta";

/** One creative: its cover, and the window with all its numbers. For the team's reports and the client's. */

export type LoadDays = (adIds: string[]) => Promise<DayTotals[] | null>;

export const FORMAT: Record<Format, string> = { video: "فيديو", image: "تصميم", catalog: "كتالوج" };

export function Cover({ c, broken, onBroken, now }: { c: Creative; broken: boolean; onBroken: () => void; now?: boolean }) {
  return c.cover && !broken ? (
    // Covers come from private storage with short-lived links, so no next/image.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={c.cover} alt="" loading={now ? "eager" : "lazy"} onError={onBroken} />
  ) : (
    <span className="cx-nocover">{FORMAT[c.format]}</span>
  );
}

function Steps({ title, rows, of }: { title: string; rows: { label: string; value: number }[]; of: number }) {
  if (!of) return null;
  return (
    <section className="cx-steps">
      <h3>{title}</h3>
      <dl>
        {rows.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd>
              <span className="cx-steps-bar" aria-hidden="true">
                <span style={{ width: `${Math.min(100, (r.value / of) * 100)}%` }} />
              </span>
              <b className="num">{fmt.short(r.value)}</b>
              <small className="num">{fmt.pct(r.value / of)}</small>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Details({
  c,
  bar,
  currency,
  from,
  to,
  compared,
  videoBase,
  loadDays,
  cover,
  about,
  children,
  onClose,
}: {
  c: Creative | null;
  bar: Bar | null;
  currency: string;
  from: string;
  to: string;
  compared: boolean;
  videoBase: string | null;
  loadDays: LoadDays;
  cover: React.ReactNode;
  /** In place of its format and dates, for a window on more than one creative. */
  about?: React.ReactNode;
  /** More about it, after its numbers. */
  children?: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [days, setDays] = useState<{ key: string; list: DayTotals[] | null } | null>(null);
  const [noVideo, setNoVideo] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (c && !d.open) d.showModal();
    if (!c && d.open) d.close();
  }, [c]);

  useEffect(() => {
    if (!c) return;
    let current = true;
    loadDays(c.ads.map((a) => a.id))
      .catch(() => null)
      .then((list) => {
        if (current) setDays({ key: c.key, list });
      });
    return () => {
      current = false;
    };
  }, [c, loadDays]);

  const money = moneyUnit(currency);
  const now = c ? rates(c.now) : null;
  const was = c?.before ? rates(c.before) : null;
  const got = c && days?.key === c.key ? days : null;
  const plays = Boolean(c && videoBase && c.videoAd && noVideo !== c.key);

  return (
    <dialog
      ref={ref}
      className="cx-dialog"
      aria-label={c?.name ?? "كرييتيف"}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {c && now ? (
        <div className="cx-dialog-box">
          <button type="button" className="cx-close" onClick={onClose} aria-label="اقفل">
            ×
          </button>
          <div className="cx-stage">
            {plays ? (
              <video
                key={c.key}
                src={`${videoBase}${c.videoAd}`}
                poster={c.cover ?? undefined}
                controls
                playsInline
                preload="metadata"
                onError={() => setNoVideo(c.key)}
              />
            ) : (
              cover
            )}
            <div className="cx-stage-links">
              {c.previewUrl ? (
                <a href={c.previewUrl} target="_blank" rel="noopener noreferrer" className="p-link">
                  شوف الإعلان على ميتا ↗
                </a>
              ) : null}
            </div>
          </div>
          <div className="cx-info">
            <header>
              <h2 dir="auto">{c.name}</h2>
              <p className="p-meta">
                {about ?? (
                  <>
                    {FORMAT[c.format]} · {c.active ? "نشط دلوقتي" : "مش نشط"}
                    {c.launched ? <> · بدأ {fmtDay(c.launched)}</> : null}
                  </>
                )}
              </p>
              {c.verdict ? (
                <p className="cx-why">
                  <Status label={VERDICT[c.verdict].label} tone={VERDICT[c.verdict].tone} /> {VERDICT[c.verdict].rule}
                </p>
              ) : null}
            </header>

            <dl className="cx-nums">
              {(
                [
                  ["العائد", fmt.roas(now.roas), "", now.roas, was?.roas, 1],
                  ["الإنفاق", fmt.int(c.now.spend), money, c.now.spend, c.before?.spend, 0],
                  ["المبيعات", fmt.int(c.now.value), money, c.now.value, c.before?.value, 1],
                  ["الطلبات", fmt.int(c.now.purchases), "", c.now.purchases, c.before?.purchases, 1],
                  ["تكلفة الطلب", fmt.int(now.cpa), money, now.cpa, was?.cpa, -1],
                  ["نسبة النقر", fmt.pct(now.ctr), "", now.ctr, was?.ctr, 1],
                  ["تكلفة ألف ظهور", fmt.int(now.cpm), money, now.cpm, was?.cpm, -1],
                  ["زيارة بقت طلب", fmt.pct(now.cvr), "", now.cvr, was?.cvr, 1],
                ] as const
              ).map(([label, text, unit, value, before, better]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    <b className="num">{text}</b>
                    {unit && text !== "—" ? <small>{unit}</small> : null}
                    <Delta now={value} before={before ?? null} better={better} />
                  </dd>
                </div>
              ))}
            </dl>

            {children}

            <section className="cx-inside">
              <h3>يوم بيوم</h3>
              {got?.list ? (
                <DayChart days={got.list} from={from} to={to} currency={currency} target={bar?.target ?? null} height={180} start="roas" />
              ) : (
                <p className="p-meta">{got ? "ماقدرناش نجيب الأيام. اقفل وافتح تاني." : "بنجيب الأيام…"}</p>
              )}
            </section>

            <div className="cx-two">
              <Steps
                title="من النقرة للطلب"
                of={c.now.clicks}
                rows={[
                  { label: "نقرات", value: c.now.clicks },
                  { label: "فتحوا الصفحة", value: c.now.lpv },
                  { label: "ضافوا للسلة", value: c.now.atc },
                  { label: "بدأوا الدفع", value: c.now.checkout },
                  { label: "طلبوا", value: c.now.purchases },
                ]}
              />
              <Steps
                title="مين كمّل الفيديو"
                of={c.format === "video" ? c.now.plays : 0}
                rows={[
                  { label: "شغّلوه", value: c.now.plays },
                  { label: "3 ثواني", value: c.now.v3s },
                  { label: "ربعه", value: c.now.p25 },
                  { label: "نصه", value: c.now.p50 },
                  { label: "3 أرباعه", value: c.now.p75 },
                  { label: "لآخره", value: c.now.p100 },
                ]}
              />
            </div>

            {c.headline || c.body ? (
              <details className="cx-days">
                <summary>نص الإعلان</summary>
                {c.headline ? (
                  <p dir="auto">
                    <strong>{c.headline}</strong>
                  </p>
                ) : null}
                <p dir="auto" className="cx-copy">
                  {c.body}
                </p>
              </details>
            ) : null}
            <details className="cx-days">
              <summary>
                الإعلانات اللي شغّالة بيه (<span className="num">{c.ads.length}</span>)
              </summary>
              <ul className="cx-ads">
                {c.ads.map((a) => (
                  <li key={a.id}>
                    <span dir="auto">
                      {a.name}
                      <small dir="auto">{a.campaign}</small>
                    </span>
                    <span className="p-meta">{a.active ? "نشط" : "واقف"}</span>
                    <b className="num">{fmt.int(a.spend)}</b>
                  </li>
                ))}
              </ul>
            </details>
            {compared ? (
              <p className="p-meta">{c.before ? "النسب الملوّنة مقارنة بالمدة اللي قبلها." : "الكرييتيف ده مااشتغلش في المدة اللي قبلها، فمفيش مقارنة."}</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
