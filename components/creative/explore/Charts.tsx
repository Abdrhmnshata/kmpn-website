"use client";

import { useEffect, useRef, useState } from "react";
import { METRICS, byWeek, valueOf, weekOf, type Group, type Metric, type Row, type Scope } from "@/lib/creative/explore";
import { addDays, daysBetween, zero, type DayTotals } from "@/lib/creative/types";
import { fmtDay } from "@/lib/creative/verdict";
import { ceiling } from "../DayChart";
import { toneOf, type Context } from "./parts";
import { METRIC, nameOf, show, unitOf } from "./words";

/** Rows side by side: a column of bars for each metric, on its own scale, so no two units share an axis. */
export function Bars({ rows, by, metrics, scope, cx }: { rows: Row[]; by: Group; metrics: Metric[]; scope: Scope; cx: Context }) {
  const most = new Map(metrics.map((m) => [m, Math.max(0, ...rows.map((r) => valueOf(r, m, scope) ?? 0))]));
  return (
    <div className="cx-scroll">
      <table className="ex-bars">
        <thead>
          <tr>
            <td />
            {metrics.map((m) => (
              <th key={m} scope="col">
                {METRIC[m]} <small>{unitOf(m, cx.currency)}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">
                <button type="button" onClick={() => cx.open(r, by, scope)} dir="auto">
                  {nameOf(r, by)}
                </button>
              </th>
              {metrics.map((m) => {
                const v = valueOf(r, m, scope);
                const top = most.get(m) || 1;
                return (
                  <td key={m}>
                    <span className="ex-bar" aria-hidden="true">
                      <span style={{ width: `${((v ?? 0) / top) * 100}%` }} />
                    </span>
                    <span className={`num ${toneOf(m, v, cx.bar)}`}>{show(m, v)}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** As many lines as there are colours that tell apart. */
export const MAX_LINES = 8;
const HEIGHT = 300;
const TOP = 12;
const BOTTOM = 26;
const LEFT = 56;

export type LoadSeries = (groups: string[][]) => Promise<DayTotals[][] | null>;

/** One metric over the period, a line for each row. */
export function Trend({ rows, by, metric, from, to, currency, load }: { rows: Row[]; by: Group; metric: Metric; from: string; to: string; currency: string; load: LoadSeries }) {
  const [weekly, setWeekly] = useState(false);
  const [got, setGot] = useState<{ key: string; series: DayTotals[][] | null } | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [width, setWidth] = useState(720);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const want = JSON.stringify([from, to, rows.map((r) => r.ads.map((a) => a.id))]);
  useEffect(() => {
    let current = true;
    const [, , groups] = JSON.parse(want) as [string, string, string[][]];
    load(groups)
      .catch(() => null)
      .then((series) => {
        if (current) setGot({ key: want, series });
      });
    return () => {
      current = false;
    };
  }, [want, load]);
  const series = got?.key === want ? got.series : undefined;

  const first = weekly ? weekOf(from) : from;
  const step = weekly ? 7 : 1;
  const days = Array.from({ length: Math.ceil(daysBetween(first, to) / step) }, (_, i) => addDays(first, i * step));
  const lines = (series ?? []).map((list) => {
    const held = new Map((weekly ? byWeek(list) : list).map((d) => [d.day, d]));
    // A day it did not run is a gap in a rate, and a zero in what adds up.
    return days.map((day) => {
      const t = held.get(day);
      return t || METRICS[metric].kind === "int" || metric === "spend" || metric === "value" ? METRICS[metric].calc(t ?? zero(), null, null) : null;
    });
  });
  const max = ceiling(Math.max(0, ...lines.flat().map((v) => v ?? 0)));
  const plot = { w: width - LEFT, h: HEIGHT - TOP - BOTTOM };
  const x = (i: number) => LEFT + (plot.w / days.length) * (i + 0.5);
  const y = (v: number) => TOP + plot.h * (1 - v / max);
  const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor(plot.w / 92))));
  const move = (clientX: number, el: Element) => {
    const i = Math.floor(((clientX - el.getBoundingClientRect().left - LEFT) / plot.w) * days.length);
    setAt(i >= 0 && i < days.length ? i : null);
  };
  const path = (values: (number | null)[]) =>
    values.reduce<string>((d, v, i) => (v === null ? d : `${d}${d && values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`), "");
  const alone = (values: (number | null)[], i: number) => (values[i - 1] ?? null) === null && (values[i + 1] ?? null) === null;
  const hit = at !== null && at < days.length ? at : null;

  return (
    <div className="cx-chart">
      <div className="ex-chart-head">
        <b>
          {METRIC[metric]} <small>{unitOf(metric, currency)}</small>
        </b>
        <div className="cx-seg" role="group" aria-label="التفصيل">
          <button type="button" aria-pressed={!weekly} onClick={() => setWeekly(false)}>
            يومي
          </button>
          <button type="button" aria-pressed={weekly} onClick={() => setWeekly(true)}>
            أسبوعي
          </button>
        </div>
      </div>
      <ul className="ex-legend">
        {rows.map((r, i) => (
          <li key={r.key}>
            <span className={`ex-key ex-c${i + 1}`} aria-hidden="true" />
            <span dir="auto">{nameOf(r, by)}</span>
          </li>
        ))}
      </ul>
      <div className="cx-plot" ref={box} dir="ltr">
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`${METRIC[metric]} من ${fmtDay(from)} لـ ${fmtDay(to)}`}
          tabIndex={0}
          onPointerMove={(e) => move(e.clientX, e.currentTarget)}
          onPointerDown={(e) => move(e.clientX, e.currentTarget)}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!by) return;
            e.preventDefault();
            setAt((i) => Math.min(days.length - 1, Math.max(0, i === null ? days.length - 1 : i + by)));
          }}
        >
          {[0, max / 2, max].map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={width} y1={y(v)} y2={y(v)} className="cx-grid" />
              <text x={LEFT - 8} y={y(v) + 4} textAnchor="end" className="cx-tick">
                {show(metric, v)}
              </text>
            </g>
          ))}
          {days.map((d, i) =>
            i % every === 0 ? (
              <text key={d} x={x(i)} y={HEIGHT - 7} textAnchor="middle" className="cx-tick">
                {Number(d.slice(8))}/{Number(d.slice(5, 7))}
              </text>
            ) : null,
          )}
          {hit !== null ? <line x1={x(hit)} x2={x(hit)} y1={TOP} y2={TOP + plot.h} className="cx-cross" /> : null}
          {lines.map((values, n) => (
            <g key={rows[n]?.key ?? n} className={`ex-line ex-c${n + 1}`}>
              <path d={path(values)} />
              {values.map((v, i) => (v !== null && (i === hit || alone(values, i)) ? <circle key={i} cx={x(i)} cy={y(v)} r={4} /> : null))}
            </g>
          ))}
        </svg>
        {hit !== null && series ? (
          <div className="cx-tip ex-tip" dir="rtl" style={{ left: Math.min(Math.max(x(hit), 132), width - 132) }}>
            <strong>{weekly ? `أسبوع ${fmtDay(days[hit])}` : fmtDay(days[hit])}</strong>
            <dl>
              {lines
                .map((values, n) => ({ n, v: values[hit] }))
                .sort((a, b) => (b.v ?? -1) - (a.v ?? -1))
                .map(({ n, v }) => (
                  <div key={n}>
                    <dt>
                      <span className={`ex-key ex-c${n + 1}`} aria-hidden="true" />
                      <span dir="auto">{rows[n] ? nameOf(rows[n], by) : ""}</span>
                    </dt>
                    <dd className="num">{show(metric, v)}</dd>
                  </div>
                ))}
            </dl>
          </div>
        ) : null}
        {series ? null : <p className="ex-wait">{got?.key === want ? "ماقدرناش نجيب الأيام. جرّب تاني." : "بنجيب الأيام…"}</p>}
      </div>
    </div>
  );
}
