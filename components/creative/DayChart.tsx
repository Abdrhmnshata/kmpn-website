"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, daysBetween, zero, type DayTotals } from "@/lib/creative/types";
import { fmt, fmtDay, moneyUnit, rates } from "@/lib/creative/verdict";

/**
 * One measure a day over the period, one axis: what adds up is bars, a rate
 * is a line. The day under the pointer (or the arrow keys) shows every
 * number; the same days are in a table below.
 */

type Measure = "spend" | "value" | "roas" | "purchases" | "cpa";
const MEASURES: { key: Measure; label: string; line?: boolean }[] = [
  { key: "spend", label: "الإنفاق" },
  { key: "value", label: "المبيعات" },
  { key: "roas", label: "العائد", line: true },
  { key: "purchases", label: "الطلبات" },
  { key: "cpa", label: "تكلفة الطلب", line: true },
];

const valueOf = (d: DayTotals, m: Measure) => (m === "roas" || m === "cpa" ? rates(d)[m] : d[m]);
const show = (v: number | null, m: Measure) => (m === "roas" ? fmt.roas(v) : m === "purchases" ? fmt.int(v) : fmt.short(v));

/** The next round number at or above. */
export function ceiling(v: number) {
  if (v <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(v));
  return ([1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((n) => n * unit >= v) ?? 10) * unit;
}

const TOP = 12;
const BOTTOM = 26;
const LEFT = 52;

export function DayChart({
  days,
  from,
  to,
  currency,
  target,
  height = 230,
  start = "spend",
}: {
  days: DayTotals[];
  from: string;
  to: string;
  currency: string;
  target: number | null;
  height?: number;
  start?: Measure;
}) {
  const [measure, setMeasure] = useState<Measure>(start);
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

  // A day without ads has no row: it is a zero, not a gap in the axis.
  const held = new Map(days.map((d) => [d.day, d]));
  const list = Array.from({ length: daysBetween(from, to) }, (_, i) => {
    const day = addDays(from, i);
    return held.get(day) ?? { day, ...zero() };
  });

  const m = MEASURES.find((x) => x.key === measure) ?? MEASURES[0];
  const values = list.map((d) => valueOf(d, measure));
  const goal = measure === "roas" ? target : null;
  const max = ceiling(Math.max(0, goal ?? 0, ...values.map((v) => v ?? 0)));
  const plot = { w: width - LEFT, h: height - TOP - BOTTOM };
  const step = plot.w / list.length;
  const x = (i: number) => LEFT + step * (i + 0.5);
  const y = (v: number) => TOP + plot.h * (1 - v / max);
  const barW = Math.max(1, Math.min(26, step - (step > 6 ? 2 : 0.5)));
  const unit = measure === "roas" || measure === "purchases" ? "" : moneyUnit(currency);

  let path = "";
  if (m.line) {
    values.forEach((v, i) => {
      if (v !== null) path += `${path && values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    });
  }
  const every = Math.max(1, Math.ceil(list.length / Math.max(2, Math.floor(plot.w / 92))));
  const hit = at === null ? null : list[at];
  const move = (clientX: number, el: Element) => {
    const i = Math.floor((clientX - el.getBoundingClientRect().left - LEFT) / step);
    setAt(i >= 0 && i < list.length ? i : null);
  };

  return (
    <div className="cx-chart">
      <div className="cx-seg" role="group" aria-label="الرقم المعروض">
        {MEASURES.map((o) => (
          <button key={o.key} type="button" aria-pressed={o.key === measure} onClick={() => setMeasure(o.key)}>
            {o.label}
          </button>
        ))}
      </div>
      {/* Time runs left to right, like the numbers on it. */}
      <div className="cx-plot" ref={box} dir="ltr">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${m.label} كل يوم من ${fmtDay(from)} لـ ${fmtDay(to)}`}
          tabIndex={0}
          onPointerMove={(e) => move(e.clientX, e.currentTarget)}
          onPointerDown={(e) => move(e.clientX, e.currentTarget)}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!by) return;
            e.preventDefault();
            setAt((i) => Math.min(list.length - 1, Math.max(0, i === null ? list.length - 1 : i + by)));
          }}
        >
          {[0, max / 2, max].map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={width} y1={y(v)} y2={y(v)} className="cx-grid" />
              <text x={LEFT - 8} y={y(v) + 4} textAnchor="end" className="cx-tick">
                {measure === "roas" ? `${Number(v.toFixed(1))}x` : fmt.short(v)}
              </text>
            </g>
          ))}
          {list.map((d, i) =>
            i % every === 0 ? (
              <text key={d.day} x={x(i)} y={height - 7} textAnchor="middle" className="cx-tick">
                {Number(d.day.slice(8))}/{Number(d.day.slice(5, 7))}
              </text>
            ) : null,
          )}
          {at !== null ? <line x1={x(at)} x2={x(at)} y1={TOP} y2={TOP + plot.h} className="cx-cross" /> : null}
          {m.line ? (
            <>
              <path d={path} className="cx-line" />
              {values.map((v, i) => {
                // A day between two empty ones has no line to show it.
                const alone = v !== null && (values[i - 1] ?? null) === null && (values[i + 1] ?? null) === null;
                return v !== null && (i === at || alone) ? <circle key={i} cx={x(i)} cy={y(v)} r={4.5} className="cx-dot" /> : null;
              })}
            </>
          ) : (
            values.map((v, i) => {
              if (!v) return null;
              const h = Math.max(1, y(0) - y(v));
              const r = Math.min(4, barW / 2, h);
              const [l, t] = [x(i) - barW / 2, y(v)];
              return (
                <path
                  key={i}
                  className={at !== null && at !== i ? "cx-bar is-dim" : "cx-bar"}
                  d={`M${l} ${t + h}V${t + r}q0 ${-r} ${r} ${-r}h${barW - 2 * r}q${r} 0 ${r} ${r}V${t + h}z`}
                />
              );
            })
          )}
          {goal ? (
            <>
              <line x1={LEFT} x2={width} y1={y(goal)} y2={y(goal)} className="cx-goal" />
              {/* One string, the number isolated: split in two, the words and the number land on each other. */}
              <text x={width - 4} y={y(goal) - 6} direction="rtl" textAnchor="start" className="cx-goal-label">
                {`الهدف \u2066${fmt.roas(goal)}\u2069`}
              </text>
            </>
          ) : null}
        </svg>
        {hit && at !== null ? (
          <div className="cx-tip" dir="rtl" style={{ left: Math.min(Math.max(x(at), 92), width - 92) }}>
            <strong>{fmtDay(hit.day)}</strong>
            <dl>
              {MEASURES.map((o) => (
                <div key={o.key} className={o.key === measure ? "is-on" : undefined}>
                  <dt>{o.label}</dt>
                  <dd className="num">{show(valueOf(hit, o.key), o.key)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>
      <details className="cx-days">
        <summary>الأيام في جدول{unit ? ` (${unit})` : ""}</summary>
        <div className="cx-scroll">
          <table className="cx-table">
            <thead>
              <tr>
                <th scope="col">اليوم</th>
                {MEASURES.map((o) => (
                  <th key={o.key} scope="col">
                    {o.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...list].reverse().map((d) => (
                <tr key={d.day}>
                  <th scope="row">{fmtDay(d.day)}</th>
                  {MEASURES.map((o) => (
                    <td key={o.key} className="num">
                      {show(valueOf(d, o.key), o.key)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
