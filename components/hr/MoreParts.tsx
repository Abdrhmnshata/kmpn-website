import Link from "next/link";
import { Empty, Status } from "@/components/portal/Bits";
import { spell, clockTime, type Day, type HrRequest } from "@/lib/hr/attendance";
import { AREA, DOC_KIND, ITEM_KIND, LEAVE_STATUS, REQUEST_KIND, egp, fullDate, longDate, monthLabel, shiftMonth, shortDate } from "@/lib/hr/labels";
import { letterDate } from "@/lib/hr/letters";
import type { Doc, Letter } from "@/lib/hr/more";
import type { Rules } from "@/lib/hr/rules";
import type { PayrollRow, Person } from "@/lib/hr/types";

/** Pieces the director's and the team's pages share. */

/** What a request asks for, in one line. */
export function requestText(r: HrRequest) {
  const d = r.data as Record<string, string | number | undefined>;
  const day = r.day ? longDate(r.day) : "";
  switch (r.kind) {
    case "correction":
      return `${day}: حضور ${d.in}${d.out ? `، انصراف ${d.out}` : ""}`;
    case "permission":
      return `${day}: ${d.when === "early" ? "يمشي بدري" : "يتأخر"} ${spell(Number(d.minutes))}`;
    case "overtime":
      return `${day}: ${spell(Number(d.minutes))}`;
    case "expense":
      return `${d.label}: ${egp(Number(d.amount))}`;
    case "loan":
      return `${egp(Number(d.amount))} على ${d.installments} قسط، من ${monthLabel(String(d.start_month))}`;
    case "letter":
      return `${d.title}، لـ ${d.destination}`;
  }
}

export function RequestLine({ r, name, waiting, children }: { r: HrRequest; name?: string; waiting?: string; children?: React.ReactNode }) {
  const [label, tone] = LEAVE_STATUS[r.status];
  return (
    <div className="e-ask">
      <span className="e-line-main">
        <strong>{name ? `${name}: ${REQUEST_KIND[r.kind]}` : REQUEST_KIND[r.kind]}</strong>
        <span className="p-meta">{requestText(r)}</span>
        {r.reason ? <span className="p-meta">«{r.reason}»</span> : null}
        {r.reply ? <span className="p-meta">الرد: {r.reply}</span> : null}
        {r.data.path ? (
          <a href={`/team/hr/files/${r.id}?of=request`} target="_blank" rel="noreferrer" className="p-link">
            الإيصال
          </a>
        ) : null}
      </span>
      {children ?? <Status label={r.status === "Pending" && waiting ? `مستني ${waiting}` : label} tone={tone} />}
    </div>
  );
}

export function MonthNav({ base, month, query = "" }: { base: string; month: string; query?: string }) {
  const link = (n: number) => `${base}?month=${shiftMonth(month, n)}${query}`;
  return (
    <div className="h-month">
      <Link href={link(-1)} className="p-link" aria-label="الشهر اللي فات">
        → {monthLabel(shiftMonth(month, -1))}
      </Link>
      <h2>{monthLabel(month)}</h2>
      <Link href={link(1)} className="p-link" aria-label="الشهر الجاي">
        {monthLabel(shiftMonth(month, 1))} ←
      </Link>
    </div>
  );
}

const DAY_STATE: Record<Day["state"], [string, string]> = {
  present: ["موجود", "ok"],
  absent: ["غياب", "bad"],
  leave: ["إجازة", "warn"],
  home: ["من البيت", "info"],
  off: ["إجازة أسبوعية", "off"],
  holiday: ["إجازة رسمية", "off"],
  open: ["لسه ما سجّلش", "warn"],
  none: ["—", "off"],
};
export const dayStatus = (d: Day) => <Status label={DAY_STATE[d.state][0]} tone={DAY_STATE[d.state][1]} />;

/** "09:12 لحد 17:30". */
export const times = (d: Pick<Day, "record">) =>
  d.record?.inAt ? `${clockTime(d.record.inAt)} لحد ${clockTime(d.record.outAt) || "…"}` : "—";

/** A month of one person's days, newest first; days with nothing to say are left out. */
export function DayList({ days }: { days: readonly Day[] }) {
  const list = days.filter((d) => d.state !== "none" && (d.state !== "off" || d.record)).reverse();
  if (!list.length) return <Empty>مفيش أيام متسجّلة في الشهر ده.</Empty>;
  return (
    <div className="e-lines">
      {list.map((d) => (
        <div key={d.day} className="e-line">
          <span className="e-line-main">
            <strong>{longDate(d.day)}</strong>
            <span className="p-meta">
              {[
                d.record ? times(d) : "",
                d.worked ? spell(d.worked) : "",
                d.late ? `تأخير ${spell(d.late)}` : "",
                d.early ? `مشي بدري ${spell(d.early)}` : "",
                d.record?.source === "correction" ? "بتصحيح" : d.record?.source === "director" ? "سجّله المدير العام" : "",
              ]
                .filter(Boolean)
                .join(" · ") || "—"}
            </span>
          </span>
          {dayStatus(d)}
        </div>
      ))}
    </div>
  );
}

export function DocList({ docs, today, remove }: { docs: readonly Doc[]; today: string; remove?: (d: Doc) => React.ReactNode }) {
  if (!docs.length) return <Empty>مفيش مستندات.</Empty>;
  return (
    <div className="e-lines">
      {docs.map((d) => (
        <div key={d.id} className="e-ask">
          <span className="e-line-main">
            <a href={`/team/hr/files/${d.id}`} target="_blank" rel="noreferrer">
              <strong>{DOC_KIND[d.kind] ?? "مستند"}</strong>
            </a>
            <span className="p-meta">
              {d.name !== DOC_KIND[d.kind] ? `${d.name} · ` : ""}رفعه {d.uploadedBy || "—"}، {shortDate(d.created)}
            </span>
          </span>
          {d.expires ? <Status label={d.expires < today ? "انتهى" : `لحد ${fullDate(d.expires)}`} tone={d.expires < today ? "bad" : "off"} /> : null}
          {remove?.(d)}
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------- paper ---- */

function PaperHead({ rules, lang }: { rules: Rules; lang: "ar" | "en" }) {
  return (
    <header className="sheet-head">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/assets/kmpn-logo-ar.svg" alt="KMPN" />
      <div>
        <strong>{rules.company[lang] || rules.company.ar || "KMPN"}</strong>
        {rules.company.address ? <span>{rules.company.address}</span> : null}
      </div>
    </header>
  );
}

/** An issued letter as it prints. */
export function LetterSheet({ letter, rules }: { letter: Letter; rules: Rules }) {
  const ar = letter.lang === "ar";
  return (
    <article className="sheet" dir={ar ? "rtl" : "ltr"} lang={letter.lang}>
      <PaperHead rules={rules} lang={letter.lang} />
      <p className="sheet-meta">
        <span>
          {ar ? "رقم" : "No."} <bdi>KMPN-{letter.no}</bdi>
        </span>
        <span>{letterDate(letter.issuedOn, letter.lang)}</span>
      </p>
      <h1>{letter.title}</h1>
      <div className="sheet-body">{letter.body}</div>
      {letter.voided ? <p className="sheet-void">{ar ? "ملغي" : "VOID"}</p> : null}
    </article>
  );
}

const two = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** A month's payslip: what was added, what was taken, and the net. */
export function PaySlip({ row, person, rules }: { row: PayrollRow; person: Pick<Person, "name" | "position"> | null; rules: Rules }) {
  const day = row.base / 30;
  const plus: [string, number][] = [
    ["المرتب الأساسي", row.base],
    ["بونص", row.bonus],
    ["أوفرتايم", row.overtime],
    ...row.items.filter((l) => l.amount > 0).map((l): [string, number] => [`${ITEM_KIND[l.kind]}: ${l.label}`, l.amount]),
  ];
  const minus: [string, number][] = [
    [`جزاءات (${two.format(row.penaltyDays)} يوم)`, day * row.penaltyDays],
    [`إجازة بدون مرتب (${two.format(row.unpaidDays)} يوم)`, day * row.unpaidDays],
    ["خصومات", row.deductions],
    ["التأمينات الاجتماعية", row.insurance],
    ["ضريبة المرتبات", row.tax],
    ...row.items
      .filter((l) => l.amount < 0)
      .map((l): [string, number] => [l.kind === "loan" ? l.label : `${ITEM_KIND[l.kind]}: ${l.label}`, -l.amount]),
  ];
  const list = (title: string, lines: [string, number][]) => {
    const real = lines.filter(([, n]) => n);
    return (
      <section>
        <h2>{title}</h2>
        <dl>
          {real.length ? (
            real.map(([label, n], i) => (
              <div key={i}>
                <dt>{label}</dt>
                <dd>{two.format(n)}</dd>
              </div>
            ))
          ) : (
            <div>
              <dt>مفيش</dt>
              <dd>0</dd>
            </div>
          )}
          <div className="sheet-sum">
            <dt>الإجمالي</dt>
            <dd>{two.format(real.reduce((s, [, n]) => s + n, 0))}</dd>
          </div>
        </dl>
      </section>
    );
  };
  return (
    <article className="sheet" dir="rtl">
      <PaperHead rules={rules} lang="ar" />
      <h1>مفردات مرتب {monthLabel(row.month)}</h1>
      <p className="sheet-meta">
        <span>
          {person?.name ?? "—"}
          {person?.position ? `، ${person.position}` : ""}
        </span>
        <span>بالجنيه المصري</span>
      </p>
      <div className="sheet-cols">
        {list("الاستحقاقات", plus)}
        {list("الاستقطاعات", minus)}
      </div>
      <p className="sheet-net">
        صافي المرتب <strong>{egp(row.net)}</strong>
      </p>
    </article>
  );
}

export const areaText = (area: string, minutes: number) => `${AREA[area] ?? area}${minutes ? ` ${spell(minutes)}` : ""}`;
