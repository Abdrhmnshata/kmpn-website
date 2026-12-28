"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Empty } from "@/components/portal/Bits";
import {
  REPORTS,
  explore,
  leastSpend,
  presetOf,
  valueOf,
  type ExploreAd,
  type Filter,
  type Group,
  type Preset,
  type ReportId,
  type Result,
  type Row,
  type Scope,
  type Sort,
  type View,
} from "@/lib/creative/explore";
import type { Creative } from "@/lib/creative/report";
import { VERDICT, type Bar, type Verdict } from "@/lib/creative/verdict";
import { Cover, Details, type LoadDays } from "../Details";
import { Lanes } from "../Lanes";
import { asPaste, saveSheet } from "../sheet";
import { Bars, MAX_LINES, Trend, type LoadSeries } from "./Charts";
import { Columns, Filters, GroupPick, SortPick, type Column } from "./Controls";
import { Launches } from "./Launches";
import { Leaderboard } from "./Leaderboard";
import { Table } from "./Table";
import { RowCard, RowMore, aboutRow, type Context } from "./parts";
import { GROUP, METRIC, REPORT, SECTIONS, nameOf } from "./words";
import "./explore.css";

/**
 * The team's report: what to do now, then the ready-made reports, each with
 * its own grouping, filters, order and metrics to start from, all of them
 * open to change. The period is the page's.
 */

/** Cards at first and how many more each time; rows of the table at first. */
const CARDS = 8;
const BARS = 12;
const ROWS = 25;
const NEED: Record<NonNullable<Preset["need"]>, string> = {
  landing: "التقرير ده محتاج صفحة الهبوط بتاعة كل إعلان، ولسه ماوصلتش من ميتا. هتظهر بعد التحديث الجاي.",
  before: "مفيش قبل المدة دي أيام كفاية نقارن بيها. اختار مدة أقصر أو أحدث.",
  video: "مفيش فيديوهات اشتغلت في المدة دي.",
};

type State = {
  report: ReportId;
  group: Group;
  filters: Filter[];
  columns: Column[];
  sort: Sort;
  view: View;
  compare: boolean;
  /** Rows ticked in the table; none means the first ones. */
  picked: ReadonlySet<string>;
  cards: number;
  allRows: boolean;
};
function startOf(report: ReportId): State {
  const p = presetOf(report);
  return {
    report,
    group: p.group ?? "creative",
    filters: p.filters ?? [],
    columns: [...(p.metrics ?? []).map((metric) => ({ metric, pinned: true })), ...(p.more ?? []).map((metric) => ({ metric, pinned: false }))],
    sort: { key: p.sort ?? "spend", up: false },
    view: p.view ?? "cards",
    compare: p.compare ?? false,
    picked: new Set(),
    cards: CARDS,
    allRows: false,
  };
}
const isReport = (id: string): id is ReportId => REPORTS.some((r) => r.id === id);

export type ExplorerProps = {
  ads: ExploreAd[];
  creatives: Creative[];
  bar: Bar | null;
  target: number | null;
  currency: string;
  from: string;
  to: string;
  compared: boolean;
  /** Start of a downloaded file's name. */
  file: string;
  videoBase: string | null;
  loadDays: LoadDays;
  loadSeries: LoadSeries;
};

export function Explorer({ ads, creatives, bar, target, currency, from, to, compared, file, videoBase, loadDays, loadSeries }: ExplorerProps) {
  const [s, setS] = useState(() => startOf("top-creatives"));
  const [words, setWords] = useState("");
  const [opened, setOpened] = useState<{ row: Row; by: Group; scope: Scope } | null>(null);
  const [broken, setBroken] = useState<Record<string, true>>({});
  const [note, setNote] = useState("");
  const top = useRef<HTMLElement>(null);
  const set = (p: Partial<State>) => setS((was) => ({ ...was, ...p }));

  // The open report is in the address, so a link opens it and it outlives a reload.
  useEffect(() => {
    const read = () => {
      const id = window.location.hash.slice(1);
      if (isReport(id)) setS((was) => (was.report === id ? was : startOf(id)));
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const choose = (id: ReportId) => {
    setS(startOf(id));
    setWords("");
    setNote("");
    window.history.replaceState(window.history.state, "", `#${id}`);
  };

  const byKey = useMemo(() => new Map(creatives.map((c) => [c.key, c])), [creatives]);
  const least = useMemo(() => leastSpend(ads), [ads]);
  const { group, filters, sort } = s;
  const { rows, scope }: Result = useMemo(() => {
    const q = words.trim().toLowerCase();
    const has = (a: ExploreAd) => [a.creativeName, a.name, a.campaign].some((t) => t.toLowerCase().includes(q));
    const found = q ? new Set(ads.filter(has).map((a) => a.creative)) : null;
    return explore(found ? ads.filter((a) => found.has(a.creative)) : ads, { group, filters, sort }, least);
  }, [ads, words, group, filters, sort, least]);

  const coverOf = (c: Creative, now?: boolean) => (
    <Cover c={c} now={now} broken={c.key in broken} onBroken={() => setBroken((b) => ({ ...b, [c.key]: true }))} />
  );
  const cx: Context = { currency, bar, target, least, from, to, creatives: byKey, coverOf, open: (row, by, scope) => setOpened({ row, by, scope }) };

  const preset = presetOf(s.report);
  const { label, en, about } = REPORT[s.report];
  const metrics = s.columns.filter((c) => c.pinned).map((c) => c.metric);
  const lacks =
    preset.need === "landing" ? !ads.some((a) => a.landing) : preset.need === "before" ? !compared : preset.need === "video" ? !ads.some((a) => a.format === "video") : false;
  const chosen = rows.filter((r) => s.picked.has(r.key));
  const most = s.view === "cards" ? s.cards : s.view === "bars" ? BARS : MAX_LINES;
  const inView = (chosen.length ? chosen : rows).slice(0, s.view === "trend" ? MAX_LINES : chosen.length || most);
  const compare = s.compare && compared;
  const live = s.filters.some((f) => f.on === "live");
  const laneOf = (v: Verdict) => live && s.filters.some((f) => f.on === "pick" && f.field === "verdict" && !f.not && f.value === v);

  const table = (): (string | number | null)[][] => [
    [GROUP[s.group], "القرار", "بدأ", ...s.columns.map((c) => METRIC[c.metric])],
    ...rows.map((r) => [
      nameOf(r, s.group),
      s.group === "creative" && r.top.verdict ? VERDICT[r.top.verdict].label : "",
      r.launched,
      ...s.columns.map((c) => valueOf(r, c.metric, scope)),
    ]),
  ];
  const copy = () => {
    navigator.clipboard.writeText(asPaste(table())).then(
      () => setNote("الجدول اتنسخ. الصقه في الشيت."),
      () => setNote("المتصفح منع النسخ. استخدم «نزّل الشيت»."),
    );
  };
  const shown = opened ? byKey.get(opened.row.top.creative) : undefined;

  return (
    <>
      {bar ? (
        <Lanes
          creatives={creatives}
          coverOf={coverOf}
          isOn={laneOf}
          onPick={(v, on) => {
            choose("top-creatives");
            if (!on) return;
            set({ filters: [{ on: "pick", field: "verdict", not: false, value: v }, { on: "live" }] });
            top.current?.scrollIntoView({ block: "start" });
          }}
        />
      ) : null}

      <section className="cx-block ex" aria-labelledby="ex-title" ref={top}>
        <nav className="ex-nav" aria-label="التقارير">
          {(Object.keys(SECTIONS) as Preset["section"][]).map((section) => (
            <div key={section}>
              <h3>{SECTIONS[section]}</h3>
              {REPORTS.filter((r) => r.section === section).map((r) => (
                <button key={r.id} type="button" title={REPORT[r.id].en} aria-current={r.id === s.report ? "page" : undefined} onClick={() => choose(r.id)}>
                  <span aria-hidden="true">{REPORT[r.id].icon}</span> {REPORT[r.id].label}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="ex-main">
          <header>
            <h2 id="ex-title">
              {label} <small lang="en">{en}</small>
            </h2>
            <p className="p-meta">{about}</p>
          </header>
          {lacks && preset.need ? (
            <Empty>{NEED[preset.need]}</Empty>
          ) : preset.screen === "launches" ? (
            <Launches ads={ads} cx={cx} />
          ) : preset.screen === "board" ? (
            <Leaderboard ads={ads} cx={cx} />
          ) : (
            <>
              <div className="cx-filters">
                <input
                  type="search"
                  className="cx-search"
                  value={words}
                  onChange={(e) => setWords(e.target.value)}
                  placeholder="دوّر باسم الكرييتيف أو الحملة"
                  aria-label="دوّر في الكرييتيفز"
                />
                <GroupPick ads={ads} group={s.group} onGroup={(group) => set({ group, picked: new Set() })} />
                <SortPick sort={s.sort} onSort={(sort) => set({ sort })} />
                <label className="cx-check">
                  <input
                    type="checkbox"
                    checked={live}
                    onChange={() => set({ filters: live ? s.filters.filter((f) => f.on !== "live") : [...s.filters, { on: "live" }] })}
                  />
                  النشط بس
                </label>
                {compared ? (
                  <label className="cx-check">
                    <input type="checkbox" checked={s.compare} onChange={() => set({ compare: !s.compare })} />
                    قارن بالمدة اللي قبلها
                  </label>
                ) : null}
                <Filters ads={ads} filters={s.filters} currency={currency} onFilters={(filters) => set({ filters })} />
              </div>

              <Columns columns={s.columns} onColumns={(columns) => set({ columns })} onFull={() => setNote("5 أرقام بالكتير على الكروت. شيل واحد الأول.")} />

              <div className="cx-block-head">
                <div className="cx-seg" role="group" aria-label="طريقة العرض">
                  {(
                    [
                      ["cards", "كروت"],
                      ["bars", "أعمدة"],
                      ["trend", "مع الأيام"],
                    ] as const
                  ).map(([view, text]) => (
                    <button key={view} type="button" aria-pressed={s.view === view} onClick={() => set({ view })}>
                      {text}
                    </button>
                  ))}
                </div>
                <div className="cx-tools">
                  <button type="button" className="cx-link" onClick={copy} disabled={!rows.length}>
                    انسخ الجدول
                  </button>
                  <button type="button" className="cx-link" onClick={() => saveSheet(table(), `${file}-${s.report}-${from}-${to}`)} disabled={!rows.length}>
                    نزّل الشيت
                  </button>
                </div>
              </div>
              <p className="p-meta" role="status">
                {note}
              </p>

              {!rows.length ? (
                <Empty>مفيش حاجة بالمواصفات دي في المدة دي.</Empty>
              ) : !metrics.length ? (
                <Empty>اختار رقم من اللي فوق عشان يظهر هنا.</Empty>
              ) : s.view === "cards" ? (
                <ol className="cx-cards">
                  {inView.map((r) => (
                    <li key={r.key}>
                      <RowCard r={r} by={s.group} rank={rows.indexOf(r) + 1} metrics={metrics} scope={scope} compare={compare} cx={cx} />
                    </li>
                  ))}
                </ol>
              ) : s.view === "bars" ? (
                <Bars rows={inView} by={s.group} metrics={metrics} scope={scope} cx={cx} />
              ) : (
                <Trend rows={inView} by={s.group} metric={metrics[0]} from={from} to={to} currency={currency} load={loadSeries} />
              )}
              {chosen.length ? (
                <p className="p-meta">
                  ظاهر اللي اخترته من الجدول.{" "}
                  <button type="button" className="cx-link" onClick={() => set({ picked: new Set() })}>
                    ارجع للأوائل
                  </button>
                </p>
              ) : s.view === "cards" && rows.length > inView.length ? (
                <button type="button" className="work-chip cx-more" onClick={() => set({ cards: s.cards + CARDS * 2 })}>
                  اعرض أكتر <span className="work-chip-count num">{rows.length - inView.length}</span>
                </button>
              ) : null}

              {rows.length ? (
                <>
                  <div className="cx-block-head">
                    <h3>
                      الجدول <span className="p-count num">{rows.length}</span>
                    </h3>
                    <span className="p-meta">علّم على صفوف تشوفها لوحدها فوق. الأخضر أحسن من أغلب العمود، والأحمر أقل.</span>
                  </div>
                  <Table
                    rows={rows}
                    limit={s.allRows ? rows.length : ROWS}
                    by={s.group}
                    columns={s.columns}
                    scope={scope}
                    sort={s.sort}
                    compare={compare}
                    picked={s.picked}
                    cx={cx}
                    onSort={(sort) => set({ sort })}
                    onPicked={(picked) => set({ picked })}
                  />
                  {!s.allRows && rows.length > ROWS ? (
                    <button type="button" className="work-chip cx-more" onClick={() => set({ allRows: true })}>
                      اعرض الكل <span className="work-chip-count num">{rows.length}</span>
                    </button>
                  ) : null}
                </>
              ) : null}
            </>
          )}
        </div>
      </section>

      <Details
        c={opened && shown ? windowOf(opened.row, opened.by, shown) : null}
        bar={bar}
        currency={currency}
        from={from}
        to={to}
        compared={compared}
        videoBase={videoBase}
        loadDays={loadDays}
        cover={shown ? coverOf(shown, true) : null}
        about={opened ? aboutRow(opened.row, opened.by) : undefined}
        onClose={() => setOpened(null)}
      >
        {opened ? <RowMore r={opened.row} scope={opened.scope} cx={cx} /> : null}
      </Details>
    </>
  );
}

/** A row in the creative's window: its own numbers and ads, behind the cover of the creative that spent the most in it. */
function windowOf(r: Row, by: Group, c: Creative): Creative {
  return {
    ...c,
    key: `${by} ${r.key}`,
    name: nameOf(r, by),
    active: r.live,
    launched: r.launched,
    ads: r.ads.map((a) => ({ id: a.id, name: a.name, campaign: a.campaign, active: a.status === "ACTIVE", spend: a.now.spend })),
    now: r.now,
    before: r.before,
    verdict: by === "creative" ? c.verdict : null,
  };
}
