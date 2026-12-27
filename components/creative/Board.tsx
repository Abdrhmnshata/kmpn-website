"use client";

import { useEffect, useRef, useState } from "react";
import { Empty, Status } from "@/components/portal/Bits";
import type { Creative } from "@/lib/creative/report";
import type { DayTotals, Format, Totals } from "@/lib/creative/types";
import { VERDICT, fmt, fmtDay, moneyUnit, rates, type Bar, type Verdict } from "@/lib/creative/verdict";
import { DayChart } from "./DayChart";
import { Delta } from "./Delta";

/** What to do now, then every creative as cards or a table; each opens with all its numbers. */

export type LoadDays = (adIds: string[]) => Promise<DayTotals[] | null>;

const FORMAT: Record<Format, string> = { video: "فيديو", image: "تصميم", catalog: "كتالوج" };
const LANES: Verdict[] = ["stop", "tired", "scale", "winner"];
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

const roasTone = (roas: number | null, bar: Bar | null) =>
  roas === null || !bar ? "" : roas >= bar.target ? "is-good" : roas >= bar.floor ? "is-ok" : "is-bad";

function Cover({ c, broken, onBroken, now }: { c: Creative; broken: boolean; onBroken: () => void; now?: boolean }) {
  return c.cover && !broken ? (
    // Covers come from private storage with short-lived links, so no next/image.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={c.cover} alt="" loading={now ? "eager" : "lazy"} onError={onBroken} />
  ) : (
    <span className="cx-nocover">{FORMAT[c.format]}</span>
  );
}

/** A cell that a spreadsheet will not take for a formula. */
const cell = (v: string | number | null) => {
  if (typeof v === "number") return String(Math.round(v * 10000) / 10000);
  const s = v ?? "";
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

function download(list: Creative[], name: string) {
  const head = ["الكرييتيف", "النوع", "القرار", "نشط", "بدأ", "الإنفاق", "المبيعات", "العائد", "الطلبات", "تكلفة الطلب", "مرات الظهور", "النقرات", "نسبة النقر", "جذب أول 3 ثواني", "تكملة المشاهدة"];
  const rows = list.map((c) => {
    const r = rates(c.now);
    return [c.name, FORMAT[c.format], c.verdict ? VERDICT[c.verdict].label : "", c.active ? "أيوه" : "لأ", c.launched, c.now.spend, c.now.value, r.roas, c.now.purchases, r.cpa, c.now.impressions, c.now.clicks, r.ctr, r.hook, r.hold];
  });
  // The mark at the start is what makes Excel read the Arabic.
  const blob = new Blob(["\ufeff", [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function Board({
  creatives,
  bar,
  currency,
  from,
  to,
  compared,
  file,
  videoBase,
  loadDays,
}: {
  creatives: Creative[];
  bar: Bar | null;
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
  const [verdict, setVerdict] = useState<Verdict | "">("");
  const [format, setFormat] = useState<Format | "">("");
  const [activeOnly, setActiveOnly] = useState(false);
  const [words, setWords] = useState("");
  const [sort, setSort] = useState<SortKey>("spend");
  const [view, setView] = useState<"cards" | "table">("cards");
  const [shown, setShown] = useState(PAGE);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [broken, setBroken] = useState<Record<string, true>>({});
  const board = useRef<HTMLDivElement>(null);
  const money = moneyUnit(currency);
  const spent = creatives.reduce((n, c) => n + c.now.spend, 0);

  const q = words.trim().toLowerCase();
  const { up } = SORTS.find((s) => s.key === sort) ?? SORTS[0];
  const list = creatives
    .filter(
      (c) =>
        (!verdict || c.verdict === verdict) &&
        (!format || c.format === format) &&
        (!activeOnly || c.active) &&
        (!q || c.name.toLowerCase().includes(q) || c.ads.some((a) => a.name.toLowerCase().includes(q) || a.campaign.toLowerCase().includes(q))),
    )
    .sort((a, b) => {
      // A creative that barely spent can show any rate at all: those go last.
      if (bar && sort !== "spend" && sort !== "purchases") {
        const [ea, eb] = [a.now.spend >= bar.enough, b.now.spend >= bar.enough];
        if (ea !== eb) return ea ? -1 : 1;
      }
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
      {bar ? (
        <section className="cx-block" aria-labelledby="cx-do">
          <div className="cx-block-head">
            <h2 id="cx-do">المطلوب دلوقتي</h2>
            <span className="p-meta">الكرييتيفز النشطة بس. دوس على أي قرار تشوف اللي فيه.</span>
          </div>
          <div className="cx-lanes">
            {LANES.map((v) => {
              const all = creatives.filter((c) => c.verdict === v && c.active);
              const sum = all.reduce((n, c) => n + c.now.spend, 0);
              const on = verdict === v && activeOnly;
              return (
                <button
                  key={v}
                  type="button"
                  className={`card cx-lane is-${VERDICT[v].tone}`}
                  aria-pressed={on}
                  disabled={!all.length}
                  onClick={() => {
                    setVerdict(on ? "" : v);
                    setActiveOnly(!on);
                    setFormat("");
                    setWords("");
                    reset();
                    if (!on) board.current?.scrollIntoView({ block: "start" });
                  }}
                >
                  <span className="cx-lane-head">
                    <Status label={VERDICT[v].label} tone={VERDICT[v].tone} />
                    <b className="num">{all.length}</b>
                  </span>
                  <span className="cx-lane-thumbs">
                    {all.slice(0, 4).map((c) => (
                      <span key={c.key}>{coverOf(c)}</span>
                    ))}
                  </span>
                  <span className="cx-lane-sum">
                    {all.length ? (
                      <>
                        <span className="num">{fmt.pct(spent ? sum / spent : 0)}</span> من الإنفاق
                      </>
                    ) : (
                      "مفيش حاجة هنا"
                    )}
                  </span>
                  <span className="cx-lane-rule">{VERDICT[v].rule}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="cx-block" aria-labelledby="cx-all" ref={board}>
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
          {bar ? (
            <label className="cx-pick">
              <span>القرار</span>
              <select value={verdict} onChange={(e) => (setVerdict(e.target.value as Verdict | ""), reset())}>
                <option value="">الكل</option>
                {(Object.keys(VERDICT) as Verdict[]).map((v) => (
                  <option key={v} value={v}>
                    {VERDICT[v].label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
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
                      <b className={`num ${roasTone(r.roas, bar)}`}>{fmt.roas(r.roas)}</b>
                      <Delta now={r.roas} before={c.before ? rates(c.before).roas : null} better={1} />
                    </span>
                    <span className="cx-card-line">
                      <span className="num">{fmt.short(c.now.spend)}</span> {money} · <span className="num">{fmt.int(c.now.purchases)}</span> طلب
                    </span>
                    {c.verdict ? <Status label={VERDICT[c.verdict].label} tone={VERDICT[c.verdict].tone} /> : null}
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
                  {bar ? <th scope="col">القرار</th> : null}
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
                      {bar ? <td>{c.verdict ? <Status label={VERDICT[c.verdict].label} tone={VERDICT[c.verdict].tone} /> : null}</td> : null}
                      <td className="num">{fmt.int(c.now.spend)}</td>
                      <td className={`num ${roasTone(r.roas, bar)}`}>{fmt.roas(r.roas)}</td>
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
        bar={bar}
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

/* ---------------------------------------------------- one creative ---- */

function Bars({ title, rows, of }: { title: string; rows: { label: string; value: number }[]; of: number }) {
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

function Details({
  c,
  bar,
  currency,
  from,
  to,
  compared,
  videoBase,
  loadDays,
  cover,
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
                {FORMAT[c.format]} · {c.active ? "نشط دلوقتي" : "مش نشط"}
                {c.launched ? <> · بدأ {fmtDay(c.launched)}</> : null}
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

            <section className="cx-inside">
              <h3>يوم بيوم</h3>
              {got?.list ? (
                <DayChart days={got.list} from={from} to={to} currency={currency} target={bar?.target ?? null} height={180} start="roas" />
              ) : (
                <p className="p-meta">{got ? "ماقدرناش نجيب الأيام. اقفل وافتح تاني." : "بنجيب الأيام…"}</p>
              )}
            </section>

            <div className="cx-two">
              <Bars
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
              <Bars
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
