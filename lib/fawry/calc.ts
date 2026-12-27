/**
 * The Fawry codes dashboard's arithmetic, apart from where the numbers come
 * from. Codes and planned spend: the team's sheet. Balance and spend: Meta.
 */

export type CodeStatus = "Paid" | "Pending" | "Expired" | "";
export type CodeRow = {
  /** The row's number in the sheet. */
  row: number;
  date: string;
  /** The date cell as written, to know the row again before writing on it. */
  dateText: string;
  platform: string;
  expected: number | null;
  amount: number | null;
  code: string;
  status: string;
};
/** Column letters, found by their headings. */
export type Columns = { date: string; expected: string; code: string; status: string; last: string };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const FIRST_YEAR = 2026;

export const amountOf = (text: string) => (/\d/.test(text) ? Number(text.replace(/[^\d.]/g, "")) : null);
const letter = (i: number) => String.fromCharCode(65 + i);
const pad = (n: number | string) => String(n).padStart(2, "0");

/**
 * The tab as rows. Dates are written "27-[Sun]-Dec" without a year: the
 * weekday tells which year it is. Throws, naming it, when a column is gone.
 */
export function readCodes(values: string[][]): { rows: CodeRow[]; columns: Columns } {
  const head = values[0] ?? [];
  const find = (re: RegExp, name: string) => {
    const i = head.findIndex((h) => re.test(String(h)));
    if (i < 0) throw new Error(`no "${name}" column in the first row`);
    return i;
  };
  const at = {
    date: find(/تاريخ|date/i, "التاريخ"),
    expected: find(/متوقع|expected/i, "الصرف المتوقع"),
    platform: find(/منص|platform/i, "المنصة"),
    amount: find(/مبلغ|amount/i, "مبلغ الكود"),
    code: find(/رقم|code/i, "رقم الكود"),
    status: find(/حال|status/i, "الحالة"),
  };
  const rows: CodeRow[] = [];
  for (let i = 1; i < values.length; i++) {
    const cell = (c: number) => String(values[i]?.[c] ?? "").trim();
    const m = /^(\d{1,2})-\[(\w{3})\]-(\w{3})/.exec(cell(at.date));
    if (!m) continue;
    const month = MONTHS.indexOf(m[3].toLowerCase());
    const weekday = WEEKDAYS.indexOf(m[2].toLowerCase());
    if (month < 0 || weekday < 0) continue;
    let year = FIRST_YEAR;
    while (year < FIRST_YEAR + 14 && new Date(Date.UTC(year, month, Number(m[1]))).getUTCDay() !== weekday) year += 1;
    const code = cell(at.code).replace(/\s/g, "");
    const amount = amountOf(cell(at.amount));
    rows.push({
      row: i + 1,
      date: `${year}-${pad(month + 1)}-${pad(m[1])}`,
      dateText: cell(at.date),
      platform: cell(at.platform) || "Meta",
      expected: amountOf(cell(at.expected)),
      amount,
      code,
      // A code written down with no state yet is waiting to be paid.
      status: cell(at.status) || (code || amount !== null ? "Pending" : ""),
    });
  }
  return {
    rows,
    columns: {
      date: letter(at.date),
      expected: letter(at.expected),
      code: letter(at.code),
      status: letter(at.status),
      last: letter(Math.max(...Object.values(at))),
    },
  };
}

export type Money = {
  /** Meta's available balance now. */
  balance: number;
  /** All the money the account ever got: what it spent and what is left. */
  funded: number;
};
export type Base = { funded: number; paid: number } | null;
export type Clock = { today: string; /** Hours since midnight, 0 to 24. */ hour: number };

export const plusDays = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

/** Day and hour in the account's time zone. */
export function clockIn(timezone: string, now = new Date()): Clock {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(now);
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit" })
    .format(now)
    .split(":")
    .map(Number);
  return { today, hour: (h % 24) + m / 60 };
}

/** Unpaid codes older than this are taken as forgotten, not coming. */
const WAIT_DAYS = 7;
/** Differences below this are rounding, not a code on its way. */
const NOISE = 100;
/** Before this hour today's spend says little: yesterday's pace is used. */
const EARLY_HOUR = 3;

export type PlanDay = {
  date: string;
  /** Planned spend in the sheet; null when nobody wrote it. */
  plan: number | null;
  /** What is still to be spent of it. */
  need: number;
  pending: number;
  gap: number;
  codes: { row: number; code: string; amount: number; date: string }[];
};

export type Summary = {
  balance: number;
  todaySpend: number;
  /** How many hours the balance lasts at this pace; null when nothing is being spent. */
  hours: number | null;
  rate: number;
  rateFrom: "today" | "yesterday";
  /** Above 0: paid but not on Meta yet. Below 0: on Meta with no code marked paid for it. */
  drift: number;
  paidTotal: number;
  funded: number;
  waiting: { count: number; amount: number };
  days: PlanDay[];
  weekGap: number;
  blankDays: number;
};

const metaCodes = (rows: CodeRow[]) => rows.filter((c) => c.platform === "Meta" && (c.code || c.amount !== null));

export function summarize(rows: CodeRow[], money: Money, spend: Map<string, number>, base: Base, clock: Clock): Summary {
  const { today, hour } = clock;
  const codes = metaCodes(rows).sort((a, b) => a.date.localeCompare(b.date));
  // The first planned spend written for a day is the day's.
  const plan = new Map<string, number>();
  for (const c of rows) if (c.platform === "Meta" && c.expected !== null && !plan.has(c.date)) plan.set(c.date, c.expected);

  const paidTotal = codes.filter((c) => c.status === "Paid").reduce((n, c) => n + (c.amount ?? 0), 0);
  const spent = spend.get(today) ?? 0;
  const fromToday = hour >= EARLY_HOUR && spent > 0;
  const rate = fromToday ? spent / hour : (spend.get(plusDays(today, -1)) ?? 0) / 24;
  const raw = base ? Math.round(paidTotal - base.paid - (money.funded - base.funded)) : 0;
  const drift = Math.abs(raw) < NOISE ? 0 : raw;

  const waiting = codes.filter(
    (c): c is CodeRow & { amount: number } => c.status === "Pending" && Boolean(c.amount) && c.date >= plusDays(today, -WAIT_DAYS),
  );
  // Money already on Meta for a code still marked waiting must not count twice.
  const landed = new Set<number>();
  let unclaimed = Math.max(0, -drift);
  for (const c of waiting) {
    if (unclaimed && c.amount <= unclaimed + NOISE) {
      landed.add(c.row);
      unclaimed = Math.max(0, unclaimed - c.amount);
    }
  }

  let open = Math.round(money.balance) + Math.max(0, drift);
  const days: PlanDay[] = [];
  for (let i = 0; i < 7; i++) {
    const date = plusDays(today, i);
    const planned = plan.get(date) ?? null;
    const need = planned === null ? 0 : i ? planned : Math.max(0, Math.round(planned - spent));
    const mine = waiting.filter((c) => (i ? c.date === date : c.date <= date));
    const pending = mine.reduce((n, c) => n + (landed.has(c.row) ? 0 : c.amount), 0);
    const gap = Math.ceil(Math.max(0, need - open - pending) / 1000) * 1000;
    days.push({ date, plan: planned, need, pending, gap, codes: mine.map(({ row, code, amount, date: d }) => ({ row, code, amount, date: d })) });
    open += pending + gap - need;
  }

  return {
    balance: Math.round(money.balance),
    todaySpend: Math.round(spent),
    hours: rate > 0 ? Math.round(money.balance / rate) : null,
    rate: Math.round(rate),
    rateFrom: fromToday ? "today" : "yesterday",
    drift,
    paidTotal,
    funded: money.funded,
    waiting: { count: waiting.length, amount: waiting.reduce((n, c) => n + c.amount, 0) },
    days,
    weekGap: days.reduce((n, d) => n + d.gap, 0),
    blankDays: days.filter((d) => d.plan === null).length,
  };
}

export type MonthDay = { date: string; paid: number; spend: number | null };

/** The month's last day; `month` is YYYY-MM. */
export const lastDayOf = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);

/** Codes paid against Meta's spend, for every day of a month (YYYY-MM). */
export function monthOf(rows: CodeRow[], spend: Map<string, number>, month: string): MonthDay[] {
  const count = Number(lastDayOf(month).slice(8));
  const paid = new Map<string, number>();
  for (const c of metaCodes(rows)) if (c.status === "Paid") paid.set(c.date, (paid.get(c.date) ?? 0) + (c.amount ?? 0));
  return Array.from({ length: count }, (_, i) => {
    const date = `${month}-${pad(i + 1)}`;
    return { date, paid: paid.get(date) ?? 0, spend: spend.get(date) ?? null };
  });
}

export const codesOf = (rows: CodeRow[], month: string) => metaCodes(rows).filter((c) => c.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date) || b.row - a.row);

export const monthsOf = (rows: CodeRow[], today: string) =>
  [...new Set([today.slice(0, 7), ...metaCodes(rows).map((c) => c.date.slice(0, 7))])].sort().reverse();
