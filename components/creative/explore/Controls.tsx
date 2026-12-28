"use client";

import { useState } from "react";
import {
  GROUPS,
  MAX_PINS,
  METRICS,
  METRIC_KEYS,
  OPS,
  SORTS,
  isTag,
  valuesOf,
  type ExploreAd,
  type Filter,
  type Group,
  type Metric,
  type Op,
  type Picked,
  type Sort,
  type SortKey,
} from "@/lib/creative/explore";
import { FIELD, GROUP, METRIC, OP, sayFilter, saySort, sayValue, unitOf } from "./words";

/** The bar over a report: how it groups, orders and filters, and which metrics it shows. */

export type Column = { metric: Metric; pinned: boolean };

export function SortPick({ sort, onSort }: { sort: Sort; onSort: (s: Sort) => void }) {
  const value = (s: Sort) => `${s.key} ${s.up ? "up" : "down"}`;
  const listed = SORTS.some((s) => value(s) === value(sort));
  return (
    <label className="cx-pick">
      <span>رتّب بـ</span>
      <select
        value={value(sort)}
        onChange={(e) => {
          const [key, way] = e.target.value.split(" ");
          onSort({ key: key as SortKey, up: way === "up" });
        }}
      >
        {(listed ? SORTS : [sort, ...SORTS]).map((s) => (
          <option key={value(s)} value={value(s)}>
            {saySort(s.key, s.up)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function GroupPick({ ads, group, onGroup }: { ads: ExploreAd[]; group: Group; onGroup: (g: Group) => void }) {
  const known = (g: Group) => g === group || (!isTag(g) && g !== "landing") || ads.some((a) => GROUPS[g](a));
  return (
    <label className="cx-pick">
      <span>جمّع بـ</span>
      <select value={group} onChange={(e) => onGroup(e.target.value as Group)}>
        {(Object.keys(GROUP) as Group[]).filter(known).map((g) => (
          <option key={g} value={g}>
            {GROUP[g]}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The filters in use, and a small form to add one. */
export function Filters({ ads, filters, currency, onFilters }: { ads: ExploreAd[]; filters: Filter[]; currency: string; onFilters: (f: Filter[]) => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <>
      {filters.map((f, i) => (
        <button key={i} type="button" className="ex-chip" onClick={() => onFilters(filters.filter((_, j) => j !== i))}>
          {sayFilter(f, currency)} <span aria-hidden="true">×</span>
          <span className="sr-only">شيل الفلتر</span>
        </button>
      ))}
      <button type="button" className="cx-link" aria-expanded={adding} onClick={() => setAdding((a) => !a)}>
        + فلتر
      </button>
      {adding ? (
        <NewFilter
          ads={ads}
          currency={currency}
          onAdd={(f) => {
            onFilters([...filters, f]);
            setAdding(false);
          }}
        />
      ) : null}
    </>
  );
}

type On = Picked | "name" | "launch" | `m:${Metric}`;

function NewFilter({ ads, currency, onAdd }: { ads: ExploreAd[]; currency: string; onAdd: (f: Filter) => void }) {
  const [on, setOn] = useState<On>("format");
  const metric = on.startsWith("m:") ? (on.slice(2) as Metric) : null;
  const picked = metric || on === "name" || on === "launch" ? null : (on as Picked);
  const values = picked ? valuesOf(ads, picked) : [];
  const percent = metric !== null && METRICS[metric].kind === "pct";

  return (
    <form
      className="ex-new"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const op = String(form.get("op"));
        const value = String(form.get("value") ?? "").trim();
        if (metric) onAdd({ on: "metric", metric, op: op as Op, value: percent ? Number(value) / 100 : Number(value) });
        else if (picked) onAdd({ on: "pick", field: picked, not: op === "not", value });
        else if (on === "launch") onAdd({ on: "launch", op: op === "before" ? "before" : "from", value });
        else if (value) onAdd({ on: "name", value });
      }}
    >
      <select aria-label="الفلتر على" value={on} onChange={(e) => setOn(e.target.value as On)}>
        <optgroup label="الإعلان">
          {(Object.keys(FIELD) as Picked[])
            .filter((f) => valuesOf(ads, f).some(Boolean))
            .map((f) => (
              <option key={f} value={f}>
                {FIELD[f]}
              </option>
            ))}
          <option value="name">الاسم</option>
          <option value="launch">يوم البداية</option>
        </optgroup>
        <optgroup label="الأرقام">
          {METRIC_KEYS.map((m) => (
            <option key={m} value={`m:${m}`}>
              {METRIC[m]}
            </option>
          ))}
        </optgroup>
      </select>
      {on === "name" ? null : (
        <select key={metric ? "op metric" : `op ${on}`} name="op" aria-label="الشرط">
          {metric ? (
            (Object.keys(OPS) as Op[]).map((o) => (
              <option key={o} value={o}>
                {OP[o]}
              </option>
            ))
          ) : on === "launch" ? (
            <>
              <option value="from">من يوم</option>
              <option value="before">قبل يوم</option>
            </>
          ) : (
            <>
              <option value="is">هو</option>
              <option value="not">مش</option>
            </>
          )}
        </select>
      )}
      {picked ? (
        <select key={`value ${on}`} name="value" aria-label="القيمة">
          {values.map((v) => (
            <option key={v} value={v}>
              {sayValue(picked, v)}
            </option>
          ))}
        </select>
      ) : (
        <input
          key={`value ${on}`}
          name="value"
          aria-label="القيمة"
          required
          type={metric ? "number" : on === "launch" ? "date" : "text"}
          step="any"
          placeholder={metric ? (percent ? "%" : unitOf(metric, currency)) : on === "name" ? "كلمة من الاسم" : undefined}
        />
      )}
      <button type="submit" className="btn-outline ex-add">
        ضيف
      </button>
    </form>
  );
}

/** The metrics of a report: numbered ones are on the cards and charts, the rest in the table only. */
export function Columns({ columns, onColumns, onFull }: { columns: Column[]; onColumns: (c: Column[]) => void; onFull: () => void }) {
  const pinned = columns.filter((c) => c.pinned);
  const free = METRIC_KEYS.filter((m) => !columns.some((c) => c.metric === m));
  const full = pinned.length >= MAX_PINS;
  return (
    <div className="ex-columns" role="group" aria-label="الأرقام المعروضة">
      {columns.map((c) => {
        const at = pinned.indexOf(c) + 1;
        return (
          <span key={c.metric} className={at ? "ex-column is-on" : "ex-column"}>
            <button
              type="button"
              aria-pressed={c.pinned}
              title={at ? "ظاهر على الكروت والرسم. دوس يبقى في الجدول بس." : "في الجدول بس. دوس يظهر على الكروت والرسم."}
              onClick={() => (!at && full ? onFull() : onColumns(columns.map((o) => (o === c ? { ...o, pinned: !o.pinned } : o))))}
            >
              {at ? <span className="ex-n num">{at}</span> : null}
              {METRIC[c.metric]}
            </button>
            <button type="button" aria-label={`شيل ${METRIC[c.metric]}`} onClick={() => onColumns(columns.filter((o) => o !== c))}>
              ×
            </button>
          </span>
        );
      })}
      <select aria-label="ضيف رقم" value="" onChange={(e) => onColumns([...columns, { metric: e.target.value as Metric, pinned: !full }])}>
        <option value="" disabled>
          + رقم
        </option>
        {free.map((m) => (
          <option key={m} value={m}>
            {METRIC[m]}
          </option>
        ))}
      </select>
    </div>
  );
}
