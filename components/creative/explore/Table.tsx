"use client";

import { Status } from "@/components/portal/Bits";
import { METRICS, standings, valueBefore, valueOf, type Group, type Metric, type Row, type Scope, type Sort, type SortKey } from "@/lib/creative/explore";
import { VERDICT, fmtDay } from "@/lib/creative/verdict";
import { Delta } from "../Delta";
import { RowCover, toneOf, type Context } from "./parts";
import { GROUP, METRIC, ads, creatives, nameOf, show, unitOf } from "./words";

/** Every row of a report. A column's head orders by it; a ticked row is one the cards and charts show. */
export function Table({
  rows,
  limit,
  by,
  columns,
  scope,
  sort,
  compare,
  picked,
  cx,
  onSort,
  onPicked,
}: {
  rows: Row[];
  limit: number;
  by: Group;
  columns: { metric: Metric; pinned: boolean }[];
  scope: Scope;
  sort: Sort;
  compare: boolean;
  picked: ReadonlySet<string>;
  cx: Context;
  onSort: (s: Sort) => void;
  onPicked: (keys: Set<string>) => void;
}) {
  const single = by === "creative" || by === "ad";
  const metrics = columns.map((c) => c.metric);
  const ranks = new Map(metrics.map((m) => [m, standings(rows, m, scope)]));
  const shown = rows.slice(0, limit);
  const all = shown.length > 0 && shown.every((r) => picked.has(r.key));

  /** Green for what beats most of its column, red for what trails it; ROAS and scores have lines of their own. */
  const tone = (m: Metric, v: number | null) => {
    const own = toneOf(m, v, cx.bar);
    if (own) return own;
    const at = ranks.get(m)?.(v) ?? null;
    return at === null ? "" : at >= 0.75 ? "is-good" : at < 0.25 ? "is-bad" : "";
  };
  const head = (key: SortKey, label: React.ReactNode, title?: string) => {
    const on = sort.key === key;
    return (
      <th key={key} scope="col" aria-sort={on ? (sort.up ? "ascending" : "descending") : undefined} title={title}>
        <button type="button" onClick={() => onSort({ key, up: on ? !sort.up : key === "name" })}>
          {label}
          {on ? <span aria-hidden="true">{sort.up ? " ↑" : " ↓"}</span> : null}
        </button>
      </th>
    );
  };
  const mean = (m: Metric) => {
    const values = rows.map((r) => valueOf(r, m, scope)).filter((v) => v !== null);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };

  return (
    <div className="cx-scroll">
      <table className="cx-table cx-table-main ex-table">
        <thead>
          <tr>
            <th scope="col">
              <input
                type="checkbox"
                aria-label="اختار كل اللي ظاهر"
                checked={all}
                onChange={() => onPicked(all ? new Set() : new Set(shown.map((r) => r.key)))}
              />
            </th>
            {head("name", GROUP[by])}
            {single ? head("launched", "بدأ") : null}
            {metrics.map((m) => head(m, METRIC[m], unitOf(m, cx.currency) || undefined))}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.key}>
              <td>
                <input
                  type="checkbox"
                  aria-label={`اختار ${nameOf(r, by)}`}
                  checked={picked.has(r.key)}
                  onChange={() => {
                    const next = new Set(picked);
                    if (!next.delete(r.key)) next.add(r.key);
                    onPicked(next);
                  }}
                />
              </td>
              <th scope="row">
                <button type="button" className="cx-row" onClick={() => cx.open(r, by, scope)}>
                  <span className="cx-row-thumb">
                    <RowCover r={r} cx={cx} />
                  </span>
                  <span>
                    <span className="ex-row-name" dir="auto">
                      {nameOf(r, by)}
                    </span>
                    <small>
                      {single ? ads(r.ads.length) : creatives(r.creatives.length)}
                      {[r.top.tags.angle, r.top.tags.product].filter((t) => single && t).map((t) => ` · ${t}`)}
                      {r.claims.length ? " · راجع النص" : null}
                    </small>
                  </span>
                </button>
                {by === "creative" && r.top.verdict ? <Status label={VERDICT[r.top.verdict].label} tone={VERDICT[r.top.verdict].tone} /> : null}
              </th>
              {single ? <td>{r.launched ? fmtDay(r.launched) : "—"}</td> : null}
              {metrics.map((m) => {
                const v = valueOf(r, m, scope);
                return (
                  <td key={m} className="num">
                    <span className={tone(m, v)}>{show(m, v)}</span>
                    {compare ? <Delta now={v} before={valueBefore(r, m, scope)} better={METRICS[m].better} /> : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <th scope="row">الكل مع بعض</th>
            {single ? <td /> : null}
            {metrics.map((m) => (
              <td key={m} className="num">
                {show(m, METRICS[m].calc(scope.now, scope.now, null))}
              </td>
            ))}
          </tr>
          <tr>
            <td />
            <th scope="row">متوسط الصف</th>
            {single ? <td /> : null}
            {metrics.map((m) => (
              <td key={m} className="num">
                {show(m, mean(m))}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
