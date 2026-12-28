"use client";

import { useState } from "react";
import { Empty } from "@/components/portal/Bits";
import type { Creative } from "@/lib/creative/report";
import type { Format, Totals } from "@/lib/creative/types";
import { fmt, moneyUnit, rates } from "@/lib/creative/verdict";
import { Delta } from "./Delta";
import { Cover, Details, FORMAT, type LoadDays } from "./Details";
import { saveSheet } from "./sheet";

/** The client's report: every creative as cards or a table; each opens with all its numbers. The team's is in ./explore. */

const PAGE = 24;

type SortKey = "spend" | "roas" | "purchases" | "cpa" | "ctr" | "hook" | "hold" | "value";
/** `up`: the smallest first (a cheaper order is the better one). */
const SORTS: { key: SortKey; label: string; up?: boolean }[] = [
  { key: "spend", label: "الإنفاق" },
  { key: "roas", label: "العائد" },
  { key: "purchases", label: "الطلبات" },
  { key: "cpa", label: "تكلفة الطلب", up: true },
  { key: "ctr", label: "نسبة النقر" },
  { key: "hook", label: "جذب أول 3 ثواني" },
];
const valueOf = (t: Totals, k: SortKey): number | null =>
  k === "spend" || k === "purchases" || k === "value" ? t[k] : rates(t)[k];

function download(list: Creative[], name: string) {
  const head = ["الكرييتيف", "النوع", "نشط", "بدأ", "الإنفاق", "المبيعات", "العائد", "الطلبات", "تكلفة الطلب", "مرات الظهور", "النقرات", "نسبة النقر", "جذب أول 3 ثواني", "تكملة المشاهدة"];
  const rows = list.map((c) => {
    const r = rates(c.now);
    return [c.name, FORMAT[c.format], c.active ? "أيوه" : "لأ", c.launched, c.now.spend, c.now.value, r.roas, c.now.purchases, r.cpa, c.now.impressions, c.now.clicks, r.ctr, r.hook, r.hold];
  });
  saveSheet([head, ...rows], name);
}

export function Board({
  creatives,
  currency,
  from,
  to,
  compared,
  file,
  videoBase,
  loadDays,
}: {
  creatives: Creative[];
  currency: string;
  from: string;
  to: string;
  compared: boolean;
  /** Name of the downloaded file. */
  file: string;
  /** Where a creative's video plays from, before its ad id; null when it cannot. */
  videoBase: string | null;
  loadDays: LoadDays;
}) {
  const [format, setFormat] = useState<Format | "">("");
  const [activeOnly, setActiveOnly] = useState(false);
  const [words, setWords] = useState("");
  const [sort, setSort] = useState<SortKey>("spend");
  const [view, setView] = useState<"cards" | "table">("cards");
  const [shown, setShown] = useState(PAGE);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [broken, setBroken] = useState<Record<string, true>>({});
  const money = moneyUnit(currency);

  const q = words.trim().toLowerCase();
  const { up } = SORTS.find((s) => s.key === sort) ?? SORTS[0];
  const list = creatives
    .filter(
      (c) =>
        (!format || c.format === format) &&
        (!activeOnly || c.active) &&
        (!q || c.name.toLowerCase().includes(q) || c.ads.some((a) => a.name.toLowerCase().includes(q) || a.campaign.toLowerCase().includes(q))),
    )
    .sort((a, b) => {
      const [va, vb] = [valueOf(a.now, sort), valueOf(b.now, sort)];
      if (va === null || vb === null) return va === vb ? b.now.spend - a.now.spend : va === null ? 1 : -1;
      return (up ? va - vb : vb - va) || b.now.spend - a.now.spend;
    });
  const open = creatives.find((c) => c.key === openKey) ?? null;
  const formats = (Object.keys(FORMAT) as Format[]).filter((f) => creatives.some((c) => c.format === f));
  const reset = () => setShown(PAGE);
  const coverOf = (c: Creative, now?: boolean) => (
    <Cover c={c} now={now} broken={c.key in broken} onBroken={() => setBroken((b) => ({ ...b, [c.key]: true }))} />
  );

  return (
    <>
      <section className="cx-block" aria-labelledby="cx-all">
        <div className="cx-block-head">
          <h2 id="cx-all">
            الكرييتيفز <span className="p-count num">{list.length}</span>
          </h2>
          <div className="cx-tools">
            <div className="cx-seg" role="group" aria-label="طريقة العرض">
              <button type="button" aria-pressed={view === "cards"} onClick={() => setView("cards")}>
                كروت
              </button>
              <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>
                جدول
              </button>
            </div>
            <button type="button" className="cx-link" onClick={() => download(list, file)} disabled={!list.length}>
              نزّل الشيت
            </button>
          </div>
        </div>

        <div className="cx-filters">
          <input
            type="search"
            className="cx-search"
            value={words}
            onChange={(e) => {
              setWords(e.target.value);
              reset();
            }}
            placeholder="دوّر باسم الكرييتيف أو الحملة"
            aria-label="دوّر في الكرييتيفز"
          />
          <label className="cx-pick">
            <span>النوع</span>
            <select value={format} onChange={(e) => (setFormat(e.target.value as Format | ""), reset())}>
              <option value="">الكل</option>
              {formats.map((f) => (
                <option key={f} value={f}>
                  {FORMAT[f]}
                </option>
              ))}
            </select>
          </label>
          <label className="cx-pick">
            <span>رتّب بـ</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="cx-check">
            <input type="checkbox" checked={activeOnly} onChange={(e) => (setActiveOnly(e.target.checked), reset())} />
            النشط بس
          </label>
        </div>

        {!list.length ? (
          <Empty>مفيش كرييتيف بالمواصفات دي في المدة دي.</Empty>
        ) : view === "cards" ? (
          <ol className="cx-cards">
            {list.slice(0, shown).map((c) => {
              const r = rates(c.now);
              return (
                <li key={c.key}>
                  <button type="button" className="cx-card" onClick={() => setOpenKey(c.key)}>
                    <span className="cx-cover">
                      {coverOf(c)}
                      <span className="cx-cover-tag">{FORMAT[c.format]}</span>
                      {c.active ? <span className="cx-cover-live">نشط</span> : null}
                    </span>
                    <span className="cx-name" dir="auto">
                      {c.name}
                    </span>
                    <span className="cx-card-roas">
                      <b className="num">{fmt.roas(r.roas)}</b>
                      <Delta now={r.roas} before={c.before ? rates(c.before).roas : null} better={1} />
                    </span>
                    <span className="cx-card-line">
                      <span className="num">{fmt.short(c.now.spend)}</span> {money} · <span className="num">{fmt.int(c.now.purchases)}</span> طلب
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="cx-scroll">
            <table className="cx-table cx-table-main">
              <thead>
                <tr>
                  <th scope="col">الكرييتيف</th>
                  <th scope="col">الإنفاق</th>
                  <th scope="col">العائد</th>
                  <th scope="col">الطلبات</th>
                  <th scope="col">تكلفة الطلب</th>
                  <th scope="col">نسبة النقر</th>
                  <th scope="col">أول 3 ثواني</th>
                  <th scope="col">التكملة</th>
                </tr>
              </thead>
              <tbody>
                {list.slice(0, shown).map((c) => {
                  const r = rates(c.now);
                  return (
                    <tr key={c.key}>
                      <th scope="row">
                        <button type="button" className="cx-row" onClick={() => setOpenKey(c.key)}>
                          <span className="cx-row-thumb">{coverOf(c)}</span>
                          <span dir="auto">{c.name}</span>
                        </button>
                      </th>
                      <td className="num">{fmt.int(c.now.spend)}</td>
                      <td className="num">{fmt.roas(r.roas)}</td>
                      <td className="num">{fmt.int(c.now.purchases)}</td>
                      <td className="num">{fmt.int(r.cpa)}</td>
                      <td className="num">{fmt.pct(r.ctr)}</td>
                      <td className="num">{fmt.pct(r.hook)}</td>
                      <td className="num">{fmt.pct(r.hold)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {list.length > shown ? (
          <button type="button" className="work-chip cx-more" onClick={() => setShown((n) => n + PAGE)}>
            اعرض أكتر <span className="work-chip-count num">{list.length - shown}</span>
          </button>
        ) : null}
      </section>

      <Details
        c={open}
        bar={null}
        currency={currency}
        from={from}
        to={to}
        compared={compared}
        videoBase={videoBase}
        loadDays={loadDays}
        cover={open ? coverOf(open, true) : null}
        onClose={() => setOpenKey(null)}
      />
    </>
  );
}
