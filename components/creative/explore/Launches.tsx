"use client";

import { useState } from "react";
import { GOALS, METRICS, OPS, WINDOWS, launches, type ExploreAd, type LaunchQuery, type Metric, type Op, type Stage } from "@/lib/creative/explore";
import { addDays } from "@/lib/creative/types";
import { Empty } from "@/components/portal/Bits";
import { fmtSpan } from "@/lib/creative/verdict";
import { SortPick } from "./Controls";
import { RowCard, type Context } from "./parts";
import { METRIC, OP, STAGE, creatives, unitOf } from "./words";

/** What was launched lately, a week at a time, and what of it reached the goal. */
export function Launches({ ads, cx }: { ads: ExploreAd[]; cx: Context }) {
  const [q, setQ] = useState<LaunchQuery>({
    goal: { metric: "roas", op: "≥", value: cx.target ?? 1 },
    days: 30,
    enough: Math.round(cx.bar?.enough ?? cx.least),
    stage: "launched",
    sort: { key: "launched", up: false },
  });
  const set = (p: Partial<LaunchQuery>) => setQ((was) => ({ ...was, ...p }));
  const { goal } = q;
  const percent = METRICS[goal.metric].kind === "pct";
  const { scope, won, count, weeks } = launches(ads, q, cx.least, cx.to);
  const metrics = [...new Set<Metric>([goal.metric, "roas", "spend", "cpa", "purchases"])].slice(0, goal.metric === "roas" ? 4 : 5);

  return (
    <>
      <div className="cx-filters">
        <div className="cx-pick" role="group" aria-label="الهدف">
          <span>الهدف</span>
          <select aria-label="الرقم" value={goal.metric} onChange={(e) => set({ goal: { ...goal, metric: e.target.value as Metric } })}>
            {GOALS.map((m) => (
              <option key={m} value={m}>
                {METRIC[m]}
              </option>
            ))}
          </select>
          <select aria-label="الشرط" value={goal.op} onChange={(e) => set({ goal: { ...goal, op: e.target.value as Op } })}>
            {(Object.keys(OPS) as Op[]).map((o) => (
              <option key={o} value={o}>
                {OP[o]}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="any"
            min="0"
            aria-label="القيمة"
            value={percent ? Number((goal.value * 100).toFixed(4)) : goal.value}
            onChange={(e) => set({ goal: { ...goal, value: Number(e.target.value) / (percent ? 100 : 1) } })}
          />
          {percent ? "%" : unitOf(goal.metric, cx.currency)}
        </div>
        <label className="cx-pick">
          <span>نزل في آخر</span>
          <select value={q.days} onChange={(e) => set({ days: Number(e.target.value) })}>
            {WINDOWS.map((d) => (
              <option key={d} value={d}>
                {d ? `${d} يوم` : "أي وقت"}
              </option>
            ))}
          </select>
        </label>
        <label className="cx-pick">
          <span>صرف كفاية من</span>
          <input type="number" min="0" step="any" value={q.enough} onChange={(e) => set({ enough: Number(e.target.value) })} />
          {unitOf("spend", cx.currency)}
        </label>
        <SortPick sort={q.sort} onSort={(sort) => set({ sort })} />
      </div>
      <div className="cx-seg" role="group" aria-label="المرحلة">
        {(Object.keys(STAGE) as Stage[]).map((s) => (
          <button key={s} type="button" aria-pressed={q.stage === s} onClick={() => set({ stage: s })}>
            {STAGE[s]} <span className="num">{count[s]}</span>
          </button>
        ))}
      </div>
      {weeks.length ? (
        weeks.map((w, i) => (
          <details key={`${q.stage} ${w.start}`} className="ex-week" open={i < 2}>
            <summary>
              {fmtSpan(w.start, addDays(w.start, 6))}
              <span className="p-meta">
                {creatives(w.rows.length)} · وصل الهدف <span className="num">{w.rows.filter((r) => won.has(r)).length}</span>
              </span>
            </summary>
            <ol className="cx-cards">
              {w.rows.map((r) => (
                <li key={r.key}>
                  <RowCard r={r} by="creative" metrics={metrics} scope={scope} compare={false} won={won.has(r)} cx={cx} />
                </li>
              ))}
            </ol>
          </details>
        ))
      ) : (
        <Empty>مفيش كرييتيف كده نزل في الأيام دي.</Empty>
      )}
    </>
  );
}
