"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Empty, Status } from "@/components/portal/Bits";
import { problemText } from "@/components/creative/problems";
import type { MonthDay, PlanDay } from "@/lib/fawry/calc";
import type { Fawry, WriteResult } from "@/lib/fawry/data";
import "@/components/creative/creative.css";
import "./fawry.css";

/**
 * The Fawry codes dashboard: how long the balance lasts, which codes are
 * needed this week, and paid codes against spend. A code is marked paid from
 * here, by the team or by the client who paid it, straight into the sheet.
 * The planned spend and the comparison are the team's (`plan`, `base`).
 */

export type FawryActions = {
  status: (row: number, code: string, to: "Paid" | "Pending") => Promise<WriteResult>;
  plan?: (day: string, was: number | null, to: number | null) => Promise<WriteResult>;
  base?: (funded: number, paid: number) => Promise<boolean>;
};

const REFRESH_MS = 5 * 60 * 1000;
const nf = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 0 });
const day = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: "UTC", ...o });
  return (d: string) => f.format(new Date(`${d}T12:00:00Z`));
};
const longDay = day({ weekday: "long", day: "numeric", month: "long" });
const shortDay = day({ day: "numeric", month: "long" });
const monthName = day({ month: "long", year: "numeric" });
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit" });

const STATE: Record<string, { label: string; tone: string }> = {
  Paid: { label: "مدفوع", tone: "ok" },
  Pending: { label: "مستني الدفع", tone: "warn" },
  Expired: { label: "منتهي", tone: "off" },
};

const WROTE: Record<Exclude<WriteResult, "ok">, string> = {
  changed: "ما اتسجلش: الصف ده اتغير في الشيت من ساعة آخر تحديث. الأرقام اتحدّثت، جرّب تاني.",
  access: "ما اتسجلش: حساب الموقع مالوش صلاحية تعديل على الشيت. شاركه معاه كـ Editor.",
  norow: "اليوم ده مش موجود في الشيت. ضيف صف بتاريخه الأول، وبعدها عدّل الرقم.",
  unknown: "مش متأكدين إنه اتسجل. افتح الشيت وراجع الصف قبل ما تجرب تاني.",
  failed: "ما اتسجلش في الشيت. جرّب تاني بعد شوية.",
};

/** The same for a client, who has no sheet to look at. */
const WROTE_CLIENT: Record<Exclude<WriteResult, "ok">, string> = {
  changed: "تغيّرت حالة هذا الكود قبل قليل. حدّثنا الأرقام، راجعها ثم جرّب مرة أخرى.",
  access: "لم نتمكن من تسجيل الدفع الآن. تواصل مع فريق كامبين.",
  norow: "لم نجد هذا الكود. تواصل مع فريق كامبين.",
  unknown: "لسنا متأكدين أن الدفع سُجّل. حدّث الصفحة وراجع حالة الكود قبل المحاولة مرة أخرى.",
  failed: "لم يُسجَّل الدفع. جرّب مرة أخرى بعد قليل.",
};

const SHEET: Record<NonNullable<Fawry["sheetProblem"]>, string> = {
  access: "حساب الموقع مالوش صلاحية على شيت الأكواد، فالأكواد مش ظاهرة.",
  columns: "عناوين الأعمدة في شيت الأكواد اتغيرت، فماقدرناش نقراه.",
  failed: "شيت الأكواد ما ردش. حدّث الصفحة بعد دقيقة.",
};

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="fw-btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          // Without clipboard access the number is still there to select.
        }
      }}
    >
      {done ? "اتنسخ" : "انسخ"}
    </button>
  );
}

/** Planned spend: saved when the person leaves the field or presses Enter. */
function PlanInput({ d, busy, save }: { d: PlanDay; busy: boolean; save: (to: number | null) => void }) {
  return (
    <input
      key={`${d.date} ${d.plan}`}
      type="number"
      min="0"
      step="1000"
      inputMode="numeric"
      className="fw-plan num"
      defaultValue={d.plan ?? ""}
      disabled={busy}
      aria-label={`الصرف المتوقع يوم ${longDay(d.date)}`}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const text = e.currentTarget.value.trim();
        const to = text === "" ? null : Math.round(Number(text));
        if (to !== null && !(to >= 0)) e.currentTarget.value = d.plan === null ? "" : String(d.plan);
        else if (to !== d.plan) save(to);
      }}
    />
  );
}

export function FawryBoard({
  data,
  here,
  sheetUrl,
  actions,
}: {
  data: Fawry;
  /** This page's address, for the month picker. */
  here: string;
  /** The team only. */
  sheetUrl?: string;
  /** Without them the page only reads. */
  actions?: FawryActions;
}) {
  const plan = actions?.plan;
  const base = actions?.base;
  /** The team's page, not a client's. */
  const team = Boolean(plan);
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string; undo?: { row: number; code: string } } | null>(null);
  const [state, setState] = useState("");
  const s = data.summary;
  const update = () => refresh(() => router.refresh());

  // The balance moves all day: read again every five minutes, while someone is looking.
  const read = useRef(0);
  useEffect(() => {
    read.current = Date.now();
  }, [data.at]);
  useEffect(() => {
    const due = () => {
      if (document.hidden || Date.now() - read.current < REFRESH_MS) return;
      read.current = Date.now();
      router.refresh();
    };
    const timer = setInterval(due, 15_000);
    document.addEventListener("visibilitychange", due);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", due);
    };
  }, [router]);

  async function write(key: string, run: () => Promise<WriteResult>, said: string, undo?: { row: number; code: string }) {
    setBusy(key);
    setNote(null);
    const result = await run().catch((): WriteResult => "unknown");
    setNote(result === "ok" ? { ok: true, text: said, undo } : { ok: false, text: (team ? WROTE : WROTE_CLIENT)[result] });
    setBusy(null);
    update();
  }

  const codes = data.codes.filter((c) => !state || c.status === state);

  return (
    <div className="cx fw">
      <div className="fw-stamp">
        <span className="p-meta">
          آخر تحديث <span className="num">{clock.format(new Date(data.at))}</span>، وبيتحدّث لوحده كل 5 دقايق
        </span>
        <button type="button" className="cx-link" onClick={update} disabled={refreshing}>
          {refreshing ? "بيتحدّث…" : "حدّث دلوقتي"}
        </button>
      </div>
      {data.metaProblem ? (
        <p role="alert" className="p-notice p-notice-err">
          رصيد ميتا مش ظاهر: {team ? problemText(data.metaProblem) : "ماقدرناش نقراه دلوقتي. جرّب بعد شوية."}
        </p>
      ) : null}
      {data.sheetProblem ? (
        <p role="alert" className="p-notice p-notice-err">
          {team ? SHEET[data.sheetProblem] : "الأكواد مش ظاهرة دلوقتي. جرّب بعد شوية."}
        </p>
      ) : null}

      {s ? (
        <>
          <section className="cx-top" aria-label="الرصيد دلوقتي">
            <div className="cx-roas">
              <span className="cx-roas-label">الرصيد يكفي</span>
              <strong className={`num ${s.hours === null ? "" : s.hours < 12 ? "is-bad" : s.hours < 24 ? "is-ok" : "is-good"}`}>
                {s.hours === null ? "—" : nf(s.hours)}
                {s.hours === null ? null : <small>ساعة</small>}
              </strong>
              <span className="cx-roas-foot">
                <span>
                  بمعدل <span className="num">{nf(s.rate)}</span> جنيه في الساعة، من صرف {s.rateFrom === "today" ? "النهارده" : "امبارح"}
                </span>
              </span>
            </div>
            <dl className="cx-tiles">
              <div>
                <dt>الرصيد على ميتا</dt>
                <dd>
                  <b className="num">{nf(s.balance)}</b>
                  <small>ج.م</small>
                </dd>
              </div>
              <div>
                <dt>صرف ميتا النهارده</dt>
                <dd>
                  <b className="num">{nf(s.todaySpend)}</b>
                  <small>ج.م</small>
                </dd>
              </div>
              <div>
                <dt>أكواد مستنية الدفع</dt>
                <dd>
                  <b className="num">{s.waiting.count}</b>
                </dd>
                <span className="p-meta">
                  بإجمالي <span className="num">{nf(s.waiting.amount)}</span> ج.م
                </span>
              </div>
              <div>
                <dt>ناقص في 7 أيام</dt>
                <dd>
                  <b className={`num ${s.weekGap ? "is-bad" : "is-good"}`}>{nf(s.weekGap)}</b>
                  <small>ج.م</small>
                </dd>
              </div>
            </dl>
          </section>
          {base && (s.drift || !data.compared) ? (
            <p className="fw-drift">
              {!data.compared ? (
                "عشان نعرف أي كود مدفوع لسه ما وصلش ميتا، ابدأ المقارنة في وقت كل الأكواد المدفوعة فيه وصلت."
              ) : s.drift > 0 ? (
                <>
                  <b className="num">{nf(s.drift)}</b> جنيه اتدفعوا ولسه ما وصلوش ميتا. محسوبين في الخطة تحت.
                </>
              ) : (
                <>
                  وصل ميتا <b className="num">{nf(-s.drift)}</b> جنيه، ولسه مفيش كود متعلّم مدفوع بيهم.
                </>
              )}{" "}
              <button
                type="button"
                className="fw-btn"
                disabled={busy === "base"}
                onClick={async () => {
                  setBusy("base");
                  const ok = await base(s.funded, s.paidTotal).catch(() => false);
                  setNote(ok ? { ok, text: "بدأنا المقارنة من دلوقتي." } : { ok, text: "ما اتحفظش. جرّب تاني." });
                  setBusy(null);
                  update();
                }}
              >
                {data.compared ? "تجاهل الفرق" : "ابدأ المقارنة"}
              </button>
            </p>
          ) : null}

          <section className="cx-block" aria-labelledby="fw-week">
            <div className="cx-block-head">
              <h2 id="fw-week">الأكواد المطلوبة الـ7 أيام الجاية</h2>
              <span className="p-meta">الرصيد + الأكواد المستنية − الصرف المتوقع، يوم بيوم.</span>
            </div>
            {note ? (
              <p role="status" className={note.ok ? "p-notice p-notice-ok" : "p-notice p-notice-err"}>
                {note.text}{" "}
                {note.undo && actions ? (
                  <button
                    type="button"
                    className="fw-btn"
                    onClick={() => {
                      const u = note.undo!;
                      void write(`c${u.row}`, () => actions.status(u.row, u.code, "Pending"), team ? `الكود ${u.code} رجع مستني الدفع.` : `أعدنا الكود ${u.code} إلى انتظار الدفع.`);
                    }}
                  >
                    رجّعه
                  </button>
                ) : null}
              </p>
            ) : null}
            <div className="cx-scroll">
              <table className="cx-table fw-week">
                <thead>
                  <tr>
                    <th scope="col">اليوم</th>
                    <th scope="col">الصرف المتوقع</th>
                    <th scope="col">ناقص</th>
                    <th scope="col">الأكواد المستنية</th>
                  </tr>
                </thead>
                <tbody>
                  {s.days.map((d, i) => (
                    <tr key={d.date}>
                      <th scope="row">{i ? longDay(d.date) : `النهارده، ${shortDay(d.date)}`}</th>
                      <td data-label="الصرف المتوقع">
                        {plan ? (
                          <PlanInput
                            d={d}
                            busy={busy === d.date}
                            save={(to) => void write(d.date, () => plan(d.date, d.plan, to), "الصرف المتوقع اتسجل في الشيت.")}
                          />
                        ) : (
                          <span className="num">{d.plan === null ? "—" : nf(d.plan)}</span>
                        )}
                        {busy === d.date ? (
                          <span className="fw-cap">بيتسجّل في الشيت…</span>
                        ) : d.plan === null ? (
                          <span className="fw-cap is-ok">مش مكتوب في الشيت</span>
                        ) : i === 0 ? (
                          <span className="fw-cap">
                            فاضل <span className="num">{nf(d.need)}</span>
                          </span>
                        ) : null}
                      </td>
                      <td data-label="ناقص" className={`num ${d.plan === null ? "" : d.gap ? "is-bad" : "is-good"}`}>{d.plan === null ? "—" : nf(d.gap)}</td>
                      <td data-label="الأكواد المستنية">
                        {d.codes.length ? (
                          <ul className="fw-codes">
                            {d.codes.map((c) => (
                              <li key={c.row}>
                                <b className="num">{nf(c.amount)}</b>
                                <span className="num">{c.code || "من غير رقم"}</span>
                                {c.date < d.date ? <Status label={`متأخر من ${shortDay(c.date)}`} tone="bad" /> : null}
                                {c.code ? <Copy text={c.code} /> : null}
                                {c.code && actions ? (
                                  <button
                                    type="button"
                                    className="fw-btn"
                                    disabled={busy !== null}
                                    onClick={() =>
                                      void write(`c${c.row}`, () => actions.status(c.row, c.code, "Paid"), team ? `الكود ${c.code} بقى Paid في الشيت.` : `سجّلنا دفع الكود ${c.code}. شكرًا لك.`, {
                                        row: c.row,
                                        code: c.code,
                                      })
                                    }
                                  >
                                    {busy === `c${c.row}` ? "بيتسجّل…" : "تم الدفع"}
                                  </button>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {s.blankDays ? (
              <p className="p-meta">
                <span className="num">{s.blankDays}</span> من الـ7 أيام صرفهم المتوقع مش مكتوب، ومش محسوبين في الناقص.
              </p>
            ) : null}
          </section>
        </>
      ) : null}

      <section className="cx-block" aria-labelledby="fw-month">
        <div className="cx-block-head">
          <h2 id="fw-month">الشحن قصاد الصرف</h2>
          <label className="cx-pick">
            <span>الشهر</span>
            <select value={data.month} onChange={(e) => router.push(`${here}?month=${e.target.value}`, { scroll: false })}>
              {data.months.map((m) => (
                <option key={m} value={m}>
                  {monthName(`${m}-01`)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {data.days ? <MonthChart days={data.days} /> : null}
      </section>

      <section className="cx-block" aria-labelledby="fw-codes">
        <div className="cx-block-head">
          <h2 id="fw-codes">
            أكواد {monthName(`${data.month}-01`)} <span className="p-count num">{codes.length}</span>
          </h2>
          <label className="cx-pick">
            <span>الحالة</span>
            <select value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">الكل</option>
              {Object.entries(STATE).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {codes.length ? (
          <div className="cx-scroll fw-list">
            <table className="cx-table">
              <thead>
                <tr>
                  <th scope="col">التاريخ</th>
                  <th scope="col">الكود</th>
                  <th scope="col">المبلغ</th>
                  <th scope="col">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {codes.map((c) => (
                  <tr key={c.row}>
                    <th scope="row">{longDay(c.date)}</th>
                    <td className="num">{c.code || "—"}</td>
                    <td className="num">{c.amount === null ? "—" : nf(c.amount)}</td>
                    <td>
                      <Status label={STATE[c.status]?.label ?? c.status} tone={STATE[c.status]?.tone ?? "off"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>مفيش أكواد هنا.</Empty>
        )}
        <p className="p-meta">
          أكواد ميتا بس.{" "}
          {sheetUrl ? (
            <>
              الأكواد والصرف المتوقع من{" "}
              <a href={sheetUrl} target="_blank" rel="noopener noreferrer" className="p-link">
                شيت الأكواد
              </a>
              . ضيف الكود هناك ويظهر هنا.
            </>
          ) : null}
        </p>
      </section>
    </div>
  );
}

const H = 240;
const PAD = { top: 12, bottom: 24, left: 48 };

/** Paid codes (bars) and Meta's spend (line): the same money on one axis. */
function MonthChart({ days }: { days: MonthDay[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const paid = days.reduce((n, d) => n + d.paid, 0);
  const spent = days.reduce((n, d) => n + (d.spend ?? 0), 0);
  const top = Math.max(1, ...days.map((d) => Math.max(d.paid, d.spend ?? 0)));
  const unit = 10 ** Math.floor(Math.log10(top));
  const max = ([1, 2, 3, 4, 5, 6, 8, 10].find((n) => n * unit >= top) ?? 10) * unit;
  const step = (width - PAD.left) / days.length;
  const x = (i: number) => PAD.left + step * (i + 0.5);
  const y = (v: number) => PAD.top + (H - PAD.top - PAD.bottom) * (1 - v / max);
  const w = Math.max(2, Math.min(22, step - 2));
  const every = step * 1 > 34 ? 1 : step * 2 > 34 ? 2 : step * 3 > 34 ? 3 : 5;
  let line = "";
  days.forEach((d, i) => {
    if (d.spend !== null) line += `${line && days[i - 1]?.spend !== null ? "L" : "M"}${x(i).toFixed(1)} ${y(d.spend).toFixed(1)}`;
  });
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left) / step);
    setAt(i >= 0 && i < days.length ? i : null);
  };
  const hit = at === null ? null : days[at];
  return (
    <div className="cx-chart">
      <p className="fw-key">
        <span className="fw-key-paid">
          أكواد مدفوعة <b className="num">{nf(paid)}</b>
        </span>
        <span className="fw-key-spend">
          صرف ميتا <b className="num">{nf(spent)}</b>
        </span>
      </p>
      <div className="cx-plot" ref={box} dir="ltr">
        <svg
          width={width}
          height={H}
          role="img"
          aria-label="الأكواد المدفوعة وصرف ميتا كل يوم في الشهر"
          tabIndex={0}
          onPointerMove={move}
          onPointerDown={move}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!by) return;
            e.preventDefault();
            setAt((i) => Math.min(days.length - 1, Math.max(0, i === null ? 0 : i + by)));
          }}
        >
          {[0, max / 2, max].map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width} y1={y(v)} y2={y(v)} className="cx-grid" />
              <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" className="cx-tick">
                {v >= 1000 ? `${v / 1000}K` : v}
              </text>
            </g>
          ))}
          {days.map((d, i) => (
            <g key={d.date}>
              {d.paid ? (
                <rect x={x(i) - w / 2} width={w} y={y(d.paid)} height={y(0) - y(d.paid)} rx={Math.min(3, w / 2)} className={at !== null && at !== i ? "cx-bar is-dim" : "cx-bar"} />
              ) : null}
              {i % every === 0 ? (
                <text x={x(i)} y={H - 6} textAnchor="middle" className="cx-tick">
                  {i + 1}
                </text>
              ) : null}
            </g>
          ))}
          <path d={line} className="fw-line-halo" />
          <path d={line} className="fw-line" />
          {hit && at !== null && hit.spend !== null ? <circle cx={x(at)} cy={y(hit.spend)} r={4.5} className="fw-dot" /> : null}
        </svg>
        {hit && at !== null ? (
          <div className="cx-tip" dir="rtl" style={{ left: Math.min(Math.max(x(at), 92), width - 92) }}>
            <strong>{longDay(hit.date)}</strong>
            <dl>
              <div>
                <dt>أكواد مدفوعة</dt>
                <dd className="num">{nf(hit.paid)}</dd>
              </div>
              <div>
                <dt>صرف ميتا</dt>
                <dd className="num">{hit.spend === null ? "—" : nf(hit.spend)}</dd>
              </div>
            </dl>
          </div>
        ) : null}
      </div>
    </div>
  );
}
