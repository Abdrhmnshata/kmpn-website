import { Status } from "@/components/portal/Bits";
import {
  SCORE_KEYS,
  TAGS,
  METRICS,
  METRIC_KEYS,
  badgesOf,
  scoreTone,
  valueBefore,
  valueOf,
  type Group,
  type Metric,
  type Row,
  type Scope,
} from "@/lib/creative/explore";
import type { Creative } from "@/lib/creative/report";
import { VERDICT, fmtDay, type Bar } from "@/lib/creative/verdict";
import { Delta } from "../Delta";
import { FORMAT } from "../Details";
import { BADGE, METRIC, SCORE, ads, creatives, nameOf, show, unitOf } from "./words";

/** What every ready-made report is given. */
export type Context = {
  currency: string;
  bar: Bar | null;
  target: number | null;
  /** The least spend that is scored. */
  least: number;
  from: string;
  to: string;
  /** Each creative by its key, for its cover. */
  creatives: Map<string, Creative>;
  coverOf: (c: Creative) => React.ReactNode;
  open: (r: Row, by: Group, scope: Scope) => void;
};

/** A value's colour where there is a line to be on either side of: ROAS against the account's goal, and scores. */
export function toneOf(m: Metric, v: number | null, bar: Bar | null): string {
  if (v === null) return "";
  if (METRICS[m].kind === "score") return `is-${scoreTone(v)}`;
  if (m === "roas" && bar) return v >= bar.target ? "is-good" : v >= bar.floor ? "is-ok" : "is-bad";
  return "";
}

/** One creative's cover, or up to four of them for a row that holds more. */
export function RowCover({ r, cx }: { r: Row; cx: Context }) {
  const list = r.creatives.flatMap((k) => cx.creatives.get(k) ?? []).slice(0, 4);
  if (list.length === 1) return cx.coverOf(list[0]);
  return (
    <span className="ex-mosaic">
      {list.map((c) => (
        <span key={c.key}>{cx.coverOf(c)}</span>
      ))}
    </span>
  );
}

const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;

export function Value({ r, m, scope, bar, compare }: { r: Row; m: Metric; scope: Scope; bar: Bar | null; compare: boolean }) {
  const v = valueOf(r, m, scope);
  return (
    <>
      <b className={`num ${toneOf(m, v, bar)}`}>{show(m, v)}</b>
      {compare ? <Delta now={v} before={valueBefore(r, m, scope)} better={METRICS[m].better} /> : null}
    </>
  );
}

/** A row as a card: its cover, what it earned, and the metrics picked. */
export function RowCard({
  r,
  by,
  rank,
  metrics,
  scope,
  compare,
  won,
  cx,
}: {
  r: Row;
  by: Group;
  rank?: number;
  metrics: Metric[];
  scope: Scope;
  compare: boolean;
  /** Reached the launch goal. */
  won?: boolean;
  cx: Context;
}) {
  const single = by === "creative" || by === "ad";
  const badges = badgesOf(r, { scope, target: cx.target, least: cx.least, to: cx.to });
  const verdict = by === "creative" ? r.top.verdict : null;
  const tags = single ? [r.top.tags.angle, r.top.tags.visual].filter(Boolean) : [creatives(r.creatives.length)];
  return (
    <button type="button" className="cx-card ex-card" onClick={() => cx.open(r, by, scope)}>
      <span className="cx-cover">
        <RowCover r={r} cx={cx} />
        {badges.length || won ? (
          <span className="ex-badges">
            {won ? <span>🎯 وصل الهدف</span> : null}
            {badges.map((b) => (
              <span key={b} title={b === "claims" ? r.claims.join("، ") : undefined}>
                {BADGE[b]}
              </span>
            ))}
          </span>
        ) : null}
        {single ? (
          <span className="cx-cover-tag">
            {FORMAT[r.top.format]}
            {r.top.length ? <span className="num"> {clock(r.top.length)}</span> : null}
          </span>
        ) : null}
        {r.live ? <span className="cx-cover-live">نشط</span> : null}
      </span>
      <span className="cx-name" dir="auto">
        {rank ? <span className="ex-rank num">{rank}. </span> : null}
        {nameOf(r, by)}
      </span>
      <span className="ex-lines">
        {metrics.map((m) => (
          <span key={m}>
            <span>{METRIC[m]}</span>
            <span>
              <Value r={r} m={m} scope={scope} bar={cx.bar} compare={compare} />
            </span>
          </span>
        ))}
      </span>
      {verdict ? <Status label={VERDICT[verdict].label} tone={VERDICT[verdict].tone} /> : null}
      <span className="ex-tags">
        {single && r.launched ? <span>بدأ {fmtDay(r.launched)}</span> : null}
        {tags.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </span>
    </button>
  );
}

/** What a row's window shows besides a creative's own numbers. */
export function RowMore({ r, scope, cx }: { r: Row; scope: Scope; cx: Context }) {
  const tags = TAGS.flatMap((t) => r.top.tags[t] ?? []);
  return (
    <>
      {r.claims.length ? <p className="p-notice p-notice-err">راجع نص الإعلان: {r.claims.join("، ")}.</p> : null}
      <section>
        <h3>الدرجات</h3>
        <dl className="ex-scores">
          {SCORE_KEYS.map((s) => {
            const v = r.scores[s] ?? null;
            return (
              <div key={s}>
                <dt>{SCORE[s]}</dt>
                <dd className={`num ${v === null ? "" : `is-${scoreTone(v)}`}`}>{v ?? "—"}</dd>
              </div>
            );
          })}
        </dl>
        <p className="p-meta">من 1 لـ 100، قصاد كل اللي ظاهر في التقرير وصرف {show("spend", cx.least)} {unitOf("spend", cx.currency)} أو أكتر.</p>
      </section>
      <details className="cx-days">
        <summary>كل الأرقام</summary>
        <dl className="ex-all">
          {METRIC_KEYS.map((m) => (
            <div key={m}>
              <dt>{METRIC[m]}</dt>
              <dd className="num">{show(m, valueOf(r, m, scope))}</dd>
            </div>
          ))}
        </dl>
      </details>
      {tags.length || r.top.landing ? (
        <p className="ex-tags">
          {tags.map((t) => (
            <span key={t}>{t}</span>
          ))}
          {r.top.landing ? <bdi>{r.top.landing}</bdi> : null}
        </p>
      ) : null}
    </>
  );
}

export const aboutRow = (r: Row, by: Group) => (by === "creative" || by === "ad" ? undefined : `${creatives(r.creatives.length)} · ${ads(r.ads.length)}`);
