import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { MetaError, accountMoney, dailySpend } from "@/lib/creative/meta";
import { SheetsError, sheetsNow, sheetsWrite } from "@/lib/reports/google";
import { adminClient } from "@/lib/supabase/admin";
import {
  clockIn,
  codesOf,
  lastDayOf,
  monthOf,
  monthsOf,
  plusDays,
  readCodes,
  summarize,
  type CodeRow,
  type Money,
  type MonthDay,
  type Summary,
} from "./calc";

/**
 * The Fawry codes dashboard: an ad account's balance on Meta against the
 * codes and planned spend in the team's Google Sheet. The accounts, and where
 * each one's sheet is, are in Supabase (0006_shared_solutions.sql). Nothing
 * here checks who is asking; the pages and actions do.
 */

export type FawryAccount = {
  id: string;
  slug: string;
  name: string;
  metaId: string;
  sheetId: string;
  tab: string;
  customerId: string | null;
  base: { funded: number; paid: number; at: string } | null;
};

export class FawryError extends Error {}

type Row = {
  id: string;
  slug: string;
  name: string;
  meta_id: string;
  sheet_id: string;
  sheet_tab: string;
  customer_id: string | null;
  base_funded: number | null;
  base_paid: number | null;
  base_at: string | null;
};

/** What `next dev` shows without the keys: .data/fawry.json, git-ignored. */
type Local = { account: Row; values: string[][]; money: Money & { timezone: string }; spend: Record<string, number>; now?: string };
async function local(): Promise<Local | null> {
  if (process.env.NODE_ENV === "production" || adminClient()) return null;
  const text = await readFile(path.join(process.cwd(), ".data", "fawry.json"), "utf8").catch(() => null);
  return text ? (JSON.parse(text) as Local) : null;
}

const read = (r: Row): FawryAccount => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  metaId: r.meta_id,
  sheetId: r.sheet_id,
  tab: r.sheet_tab,
  customerId: r.customer_id,
  base: r.base_funded === null || r.base_paid === null ? null : { funded: Number(r.base_funded), paid: Number(r.base_paid), at: r.base_at ?? "" },
});

/** Null when the tables or the key are not there yet. */
export async function fawryAccounts(): Promise<FawryAccount[] | null> {
  const db = adminClient();
  if (!db) {
    const copy = await local();
    return copy ? [read(copy.account)] : null;
  }
  const { data, error } = await db
    .from("fw_accounts")
    .select("id, slug, name, meta_id, sheet_id, sheet_tab, customer_id, base_funded, base_paid, base_at")
    .order("name");
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return null;
    throw new Error(error.message);
  }
  return (data as Row[]).map(read);
}

const quoted = (tab: string) => `'${tab.replace(/'/g, "''")}'`;
const COLUMNS = "A:J";

export type Fawry = {
  summary: Summary | null;
  /** A comparison point is set; without one, paid codes still on their way cannot be told. */
  compared: boolean;
  month: string;
  months: string[];
  days: MonthDay[] | null;
  codes: CodeRow[];
  today: string;
  /** When the numbers were read. */
  at: string;
  /** Why Meta's or the sheet's numbers are missing. */
  metaProblem: string | null;
  sheetProblem: "access" | "columns" | "failed" | null;
};

const sheetProblem = (err: unknown): Fawry["sheetProblem"] =>
  err instanceof SheetsError && (err.status === 403 || err.status === 404) ? "access" : /column/.test(String(err)) ? "columns" : "failed";

/** Each source fails on its own: without Meta the codes still show, and the other way round. */
export async function loadFawry(account: FawryAccount, wanted?: string): Promise<Fawry> {
  const copy = await local();
  const now = copy?.now ? new Date(copy.now) : new Date();
  const [sheet, money] = await Promise.all([
    (copy ? Promise.resolve(copy.values) : sheetsNow(account.sheetId, `${quoted(account.tab)}!${COLUMNS}`))
      .then((values) => ({ rows: readCodes(values).rows, problem: null as Fawry["sheetProblem"] }))
      .catch((err) => {
        console.error(`[fawry:${account.slug}] sheet:`, err instanceof Error ? err.message : err);
        return { rows: [] as CodeRow[], problem: sheetProblem(err) };
      }),
    (copy ? Promise.resolve(copy.money) : accountMoney(account.metaId)).catch((err: unknown) => {
      console.error(`[fawry:${account.slug}] balance:`, err instanceof Error ? err.message : err);
      return err instanceof MetaError ? err.reason : "failed";
    }),
  ]);

  const clock = clockIn(typeof money === "string" ? "Africa/Cairo" : money.timezone, now);
  const months = monthsOf(sheet.rows, clock.today);
  const month = wanted && months.includes(wanted) ? wanted : clock.today.slice(0, 7);
  const recent = plusDays(clock.today, -1);
  const spendOf = (from: string, to: string) =>
    copy ? Promise.resolve(new Map(Object.entries(copy.spend).filter(([d]) => d >= from && d <= to))) : dailySpend(account.metaId, from, to);
  const last = lastDayOf(month);
  let spend: Map<string, number> | null = null;
  let metaProblem = typeof money === "string" ? money : null;
  if (metaProblem !== "setup" && metaProblem !== "token") {
    spend = await Promise.all([
      spendOf(recent, clock.today),
      // Meta refuses a range that ends after today.
      spendOf(`${month}-01`, last < clock.today ? last : clock.today),
    ])
      .then(([a, b]) => new Map([...b, ...a]))
      .catch((err: unknown) => {
        console.error(`[fawry:${account.slug}] spend:`, err instanceof Error ? err.message : err);
        metaProblem ??= err instanceof MetaError ? err.reason : "failed";
        return null;
      });
  }

  return {
    summary: typeof money !== "string" && spend && !sheet.problem ? summarize(sheet.rows, money, spend, account.base, clock) : null,
    compared: account.base !== null,
    month,
    months,
    days: spend && !sheet.problem ? monthOf(sheet.rows, spend, month) : null,
    codes: codesOf(sheet.rows, month),
    today: clock.today,
    at: now.toISOString(),
    metaProblem,
    sheetProblem: sheet.problem,
  };
}

/* ------------------------------------------------------------- write ---- */

export type WriteResult = "ok" | "changed" | "access" | "norow" | "unknown" | "failed";

/**
 * One cell of the sheet, only when its row is still the one the person saw:
 * people sort and edit the sheet while the page is open. Read again after, so
 * "ok" means it is there.
 */
async function writeCell(
  account: FawryAccount,
  row: number,
  column: "expected" | "status",
  value: string | number,
  same: (r: CodeRow | undefined) => boolean,
  done: (r: CodeRow | undefined) => boolean,
): Promise<WriteResult> {
  const range = `${quoted(account.tab)}!${COLUMNS}`;
  const rowNow = async () => {
    const { rows, columns } = readCodes(await sheetsNow(account.sheetId, range));
    return { found: rows.find((r) => r.row === row), columns };
  };
  let columns;
  try {
    const before = await rowNow();
    if (done(before.found)) return "ok";
    if (!same(before.found)) return "changed";
    columns = before.columns;
  } catch (err) {
    return sheetProblem(err) === "access" ? "access" : "failed";
  }
  try {
    await sheetsWrite(account.sheetId, `${quoted(account.tab)}!${columns[column]}${row}`, value);
  } catch (err) {
    if (sheetProblem(err) === "access") return "access";
    // A lost answer may hide a write that went through: the read below tells.
  }
  try {
    return done((await rowNow()).found) ? "ok" : "failed";
  } catch {
    return "unknown";
  }
}

async function log(account: FawryAccount, entry: { who: string; what: "paid" | "pending" | "plan" | "base"; day?: string; code?: string; value?: string }) {
  const { error } = (await adminClient()?.from("fw_log").insert({ account_id: account.id, ...entry })) ?? {};
  if (error) console.error(`[fawry:${account.slug}] log:`, error.message);
}

export async function setCodeStatus(account: FawryAccount, row: number, code: string, to: "Paid" | "Pending", who: string) {
  const from = to === "Paid" ? "Pending" : "Paid";
  const result = await writeCell(
    account,
    row,
    "status",
    to,
    (r) => r?.code === code && r.status === from,
    (r) => r?.code === code && r.status === to,
  );
  if (result === "ok") await log(account, { who, what: to === "Paid" ? "paid" : "pending", code, value: String(row) });
  return result;
}

/** How long a person can take back a code they marked paid themselves. */
const UNDO_MS = 15 * 60 * 1000;

/** Whether this person marked this code paid just now: all a client may undo. */
export async function markedPaidJustNow(account: FawryAccount, code: string, who: string): Promise<boolean> {
  const db = adminClient();
  if (!db) return false;
  const { data, error } = await db
    .from("fw_log")
    .select("id")
    .eq("account_id", account.id)
    .eq("what", "paid")
    .eq("code", code)
    .eq("who", who)
    .gte("at", new Date(Date.now() - UNDO_MS).toISOString())
    .limit(1);
  if (error) console.error(`[fawry:${account.slug}] undo:`, error.message);
  return Boolean(data?.length);
}

export async function setPlannedSpend(account: FawryAccount, day: string, was: number | null, to: number | null, who: string): Promise<WriteResult> {
  let target: CodeRow | undefined;
  try {
    const { rows } = readCodes(await sheetsNow(account.sheetId, `${quoted(account.tab)}!${COLUMNS}`));
    const mine = rows.filter((r) => r.platform === "Meta" && r.date === day);
    target = mine.find((r) => r.expected !== null) ?? mine[0];
  } catch (err) {
    return sheetProblem(err) === "access" ? "access" : "failed";
  }
  if (!target) return "norow";
  const { row, dateText } = target;
  const result = await writeCell(
    account,
    row,
    "expected",
    to ?? "",
    (r) => r?.dateText === dateText && r.expected === was,
    (r) => r?.dateText === dateText && r.expected === to,
  );
  if (result === "ok") await log(account, { who, what: "plan", day, value: String(to ?? "") });
  return result;
}

/** Takes this moment as the one both totals agree at, so today's difference is not carried on. */
export async function setBase(account: FawryAccount, funded: number, paid: number, who: string) {
  const db = adminClient();
  if (!db) throw new FawryError("SUPABASE_SERVICE_ROLE_KEY is not set");
  const { error } = await db
    .from("fw_accounts")
    .update({ base_funded: funded, base_paid: paid, base_at: new Date().toISOString() })
    .eq("id", account.id);
  if (error) throw new FawryError(error.message);
  await log(account, { who, what: "base", value: `${funded} / ${paid}` });
}

