"use client";

import { useState } from "react";
import { leaderboard, type ExploreAd, type Shift } from "@/lib/creative/explore";
import { Empty } from "@/components/portal/Bits";
import { RowCard, RowCover, Value, type Context } from "./parts";
import { METRIC, SHIFT } from "./words";

const SHIFTS = 8;
const FIRST = 10;
const COLUMNS = ["spend", "roas", "purchases"] as const;

/** Creatives by spend and the places they moved, with what changed most over them. */
export function Leaderboard({ ads, cx }: { ads: ExploreAd[]; cx: Context }) {
  const [shift, setShift] = useState<Shift>("up");
  const [all, setAll] = useState(false);
  const { scope, shifts, ranked } = leaderboard(ads, cx.least, cx.from);
  return (
    <>
      <div className="cx-seg" role="group" aria-label="اللي اتغيّر">
        {(Object.keys(SHIFT) as Shift[]).map((s) => (
          <button key={s} type="button" aria-pressed={shift === s} onClick={() => setShift(s)}>
            {SHIFT[s]} <span className="num">{shifts[s].length}</span>
          </button>
        ))}
      </div>
      {shifts[shift].length ? (
        <ol className="cx-cards">
          {shifts[shift].slice(0, SHIFTS).map((r) => (
            <li key={r.key}>
              <RowCard r={r} by="creative" metrics={["spend", "roas"]} scope={scope} compare cx={cx} />
            </li>
          ))}
        </ol>
      ) : (
        <Empty>مفيش في المدة دي.</Empty>
      )}
      <p className="p-meta">زاد أو قل يعني إنفاقه اتغيّر 20% أو أكتر عن المدة اللي قبلها.</p>
      <div className="cx-scroll">
        <table className="cx-table cx-table-main ex-table">
          <thead>
            <tr>
              <th scope="col">الترتيب</th>
              <th scope="col">الكرييتيف</th>
              {COLUMNS.map((m) => (
                <th key={m} scope="col">
                  {METRIC[m]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranked.slice(0, all ? undefined : FIRST).map(({ row, moved }, i) => (
              <tr key={row.key}>
                <td className="ex-place">
                  <b className="num">{i + 1}</b>{" "}
                  {moved === null ? (
                    <small>جديد</small>
                  ) : moved ? (
                    <bdi className={`cx-delta num ${moved > 0 ? "is-up" : "is-down"}`} dir="ltr">
                      {moved > 0 ? "↑" : "↓"} {Math.abs(moved)}
                    </bdi>
                  ) : null}
                </td>
                <th scope="row">
                  <button type="button" className="cx-row" onClick={() => cx.open(row, "creative", scope)}>
                    <span className="cx-row-thumb">
                      <RowCover r={row} cx={cx} />
                    </span>
                    <span dir="auto">{row.name}</span>
                  </button>
                </th>
                {COLUMNS.map((m) => (
                  <td key={m}>
                    <Value r={row} m={m} scope={scope} bar={cx.bar} compare />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!all && ranked.length > FIRST ? (
        <button type="button" className="work-chip cx-more" onClick={() => setAll(true)}>
          اعرض الكل <span className="work-chip-count num">{ranked.length}</span>
        </button>
      ) : null}
    </>
  );
}
