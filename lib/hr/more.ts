import "server-only";
import { cache } from "react";
import type { Attendance, Clocks, HrRequest, Penalty } from "./attendance";
import type { Loan, PayItem } from "./pay";
import { rulesOn, withDefaults, type Rules, type RulesVersion } from "./rules";
import { HrError, call, client, fail, rows, type Actor } from "./store";
import { today, type PayLine } from "./types";

/**
 * HR's later phases in Supabase (supabase/migrations/0004_hr_phases.sql).
 * As in store.ts, reads do not check who is asking: callers do.
 */

/** Whether 0004 has been run; pages that need it say so instead of failing. */
export const moreReady = cache(async (): Promise<boolean> => {
  try {
    await listRules();
    return true;
  } catch (err) {
    if (err instanceof HrError && err.reason === "setup") return false;
    throw err;
  }
});

/** A read that is simply empty until 0004 has been run, for pages that came before it. */
export async function orEmpty<T>(run: () => Promise<T[]>): Promise<T[]> {
  return (await moreReady()) ? run() : [];
}

export const listRules = cache(async (): Promise<RulesVersion[]> => {
  const list = await rows<{ id: number; from_day: string; data: Partial<Rules> }>("hr_settings", "id, from_day, data", "id");
  return list.map((r) => ({ id: r.id, from: r.from_day, rules: withDefaults(r.data) }));
});

/** Today's rules. */
export const currentRules = async () => rulesOn(await listRules(), today());

export type Details = {
  employeeId: string;
  nationalId: string;
  insuranceNo: string;
  insuredWage: number | null;
  end: string | null;
  clocks: Clocks;
};

export const listDetails = cache(async (): Promise<Map<string, Details>> => {
  type Row = { employee_id: string; national_id: string; insurance_no: string; insured_wage: number | null; end_date: string | null; clocks: Clocks };
  const list = await rows<Row>("hr_details", "*", "employee_id");
  return new Map(
    list.map((r) => [
      r.employee_id,
      { employeeId: r.employee_id, nationalId: r.national_id, insuranceNo: r.insurance_no, insuredWage: r.insured_wage, end: r.end_date, clocks: r.clocks },
    ]),
  );
});

export type Doc = {
  id: string;
  employeeId: string;
  kind: string;
  name: string;
  path: string;
  size: number;
  expires: string | null;
  uploadedBy: string;
  created: string;
};

export const listDocuments = cache(async (): Promise<Doc[]> => {
  type Row = Omit<Doc, "employeeId" | "expires" | "uploadedBy" | "created"> & {
    employee_id: string;
    expires_on: string | null;
    uploaded_by: string;
    created_at: string;
  };
  return (await rows<Row>("hr_documents", "*", "created_at", false)).map((r) => ({
    id: r.id,
    employeeId: r.employee_id,
    kind: r.kind,
    name: r.name,
    path: r.path,
    size: r.size,
    expires: r.expires_on,
    uploadedBy: r.uploaded_by,
    created: r.created_at,
  }));
});

export type Template = { id: string; lang: "ar" | "en"; title: string; body: string; requestable: boolean; active: boolean };
export const listTemplates = () =>
  rows<Template>("hr_letter_templates", "id, lang, title, body, requestable, active", "lang.asc,title"); // Arabic first

export type Letter = {
  id: string;
  no: number;
  employeeId: string;
  lang: "ar" | "en";
  title: string;
  body: string;
  issuedOn: string;
  issuedBy: string;
  voided: boolean;
};

export async function listLetters(employeeId?: string): Promise<Letter[]> {
  let q = client().from("hr_letters").select("*").order("no", { ascending: false }).limit(1000);
  if (employeeId) q = q.eq("employee_id", employeeId);
  const { data, error } = await q;
  if (error) fail(error);
  return data.map((r) => ({
    id: r.id,
    no: r.no,
    employeeId: r.employee_id,
    lang: r.lang,
    title: r.title,
    body: r.body,
    issuedOn: r.issued_on,
    issuedBy: r.issued_by,
    voided: Boolean(r.voided_at),
  }));
}

export const listRequests = cache(async (): Promise<HrRequest[]> => {
  type Row = Omit<HrRequest, "employeeId" | "created" | "decidedAt" | "decidedBy"> & {
    employee_id: string;
    created_at: string;
    decided_at: string | null;
    decided_by: string;
  };
  return (await rows<Row>("hr_requests", "*", "created_at", false)).map((r) => ({
    id: r.id,
    employeeId: r.employee_id,
    kind: r.kind,
    day: r.day,
    data: r.data,
    reason: r.reason,
    status: r.status,
    stage: r.stage,
    reply: r.reply,
    created: r.created_at,
    decidedAt: r.decided_at,
    decidedBy: r.decided_by,
  }));
});

/** Attendance from `start` to `end`; one person's when `employeeId` is given. */
export async function listAttendance(start: string, end: string, employeeId?: string): Promise<Attendance[]> {
  const out: Attendance[] = [];
  for (let from = 0; ; from += 1000) {
    let q = client().from("hr_attendance").select("*").gte("day", start).lte("day", end);
    if (employeeId) q = q.eq("employee_id", employeeId);
    const { data, error } = await q.order("day").order("id").range(from, from + 999);
    if (error) fail(error);
    out.push(
      ...data.map((r) => ({
        id: r.id,
        employeeId: r.employee_id,
        day: r.day,
        inAt: r.in_at,
        outAt: r.out_at,
        source: r.source,
        checked: r.checked,
      })),
    );
    if (data.length < 1000) return out;
  }
}

export const listPenalties = cache(async (): Promise<Penalty[]> => {
  type Row = Omit<Penalty, "employeeId" | "decidedBy"> & { employee_id: string; decided_by: string };
  return (await rows<Row>("hr_penalties", "*", "day", false)).map((r) => ({
    id: r.id,
    employeeId: r.employee_id,
    day: r.day,
    area: r.area,
    minutes: r.minutes,
    days: r.days,
    status: r.status,
    reason: r.reason,
    decidedBy: r.decided_by,
  }));
});

export const listItems = cache(async (): Promise<PayItem[]> => {
  type Row = Omit<PayItem, "employeeId"> & { employee_id: string };
  return (await rows<Row>("hr_pay_items", "id, employee_id, kind, label, amount, month, monthly, until", "month", false)).map(
    ({ employee_id, ...r }) => ({ ...r, employeeId: employee_id }),
  );
});

export const listLoans = cache(async (): Promise<Loan[]> => {
  type Row = Omit<Loan, "employeeId" | "startMonth"> & { employee_id: string; start_month: string };
  return (await rows<Row>("hr_loans", "id, employee_id, amount, installments, start_month, status, note", "start_month", false)).map(
    ({ employee_id, start_month, ...r }) => ({ ...r, employeeId: employee_id, startMonth: start_month }),
  );
});

/** Closed months. */
export const listLocked = cache(async (): Promise<Set<string>> => {
  return new Set((await rows<{ month: string }>("hr_months", "month", "month")).map((r) => r.month));
});

export type Asset = {
  id: string;
  name: string;
  kind: string;
  brand: string;
  model: string;
  serial: string;
  status: "Available" | "Assigned" | "Repair" | "Retired";
  bought: string | null;
  notes: string;
};
export type AssetMove = { id: string; assetId: string; employeeId: string; given: string; returned: string | null; note: string };

export const listAssets = async (): Promise<Asset[]> =>
  (await rows<Omit<Asset, "bought"> & { bought_on: string | null }>("hr_assets", "*", "name")).map(({ bought_on, ...r }) => ({
    ...r,
    bought: bought_on,
  }));

export const listMoves = async (): Promise<AssetMove[]> => {
  type Row = { id: string; asset_id: string; employee_id: string; given_on: string; returned_on: string | null; note: string };
  return (await rows<Row>("hr_asset_moves", "*", "given_on", false)).map((r) => ({
    id: r.id,
    assetId: r.asset_id,
    employeeId: r.employee_id,
    given: r.given_on,
    returned: r.returned_on,
    note: r.note,
  }));
};

export type NoticeRow = { id: string; title: string; body: string; until: string | null };
export const listNotices = async () =>
  (await rows<NoticeRow>("hr_notices", "id, title, body, until", "created_at", false)).filter((n) => !n.until || n.until >= today());

/* -------------------------------------------------------------- files ---- */

const BUCKET = "hr-docs";
export const FILE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const FILE_MAX = 10 * 1024 * 1024;

/** A one-time address the browser sends one file to; the name is ours, not the visitor's. */
export async function uploadUrl(employeeId: string, type: string) {
  const path = `${employeeId}/${crypto.randomUUID()}.${FILE_TYPES[type]}`;
  const { data, error } = await client().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error) throw new HrError("failed", error.message);
  return { path, url: data.signedUrl };
}

/** The size of a file that did arrive, or null. */
export async function fileSize(path: string): Promise<number | null> {
  const { data, error } = await client().storage.from(BUCKET).info(path);
  return error ? null : (data.size ?? 0);
}

/** A link that works for a minute. */
export async function fileUrl(path: string) {
  const { data, error } = await client().storage.from(BUCKET).createSignedUrl(path, 60);
  if (error) throw new HrError("failed", error.message);
  return data.signedUrl;
}

export async function deleteFile(path: string) {
  const { error } = await client().storage.from(BUCKET).remove([path]);
  if (error) throw new HrError("failed", error.message);
}

/* -------------------------------------------------------------- write ---- */

export const saveRules = (rules: Rules, from: string, by: Actor) => call<null>("hr_save_settings", { p_data: rules, p_from: from }, by);

export const saveDetails = (d: Details, by: Actor) =>
  call<null>(
    "hr_save_details",
    {
      p_employee: d.employeeId,
      p_data: { national_id: d.nationalId, insurance_no: d.insuranceNo, insured_wage: d.insuredWage, end_date: d.end, clocks: d.clocks },
    },
    by,
  );

export const addDocument = (employeeId: string, d: { kind: string; name: string; path: string; size: number; expires: string | null }, by: Actor) =>
  call<string>("hr_add_document", { p_employee: employeeId, p_data: { ...d, expires_on: d.expires } }, by);
export const removeDocument = (id: string, by: Actor) => call<string>("hr_remove_document", { p_id: id }, by);

export const saveTemplate = (id: string | null, t: Omit<Template, "id">, by: Actor) =>
  call<string>("hr_save_template", { p_id: id, p_data: t }, by);
export const issueLetter = (
  l: { employeeId: string; requestId: string | null; lang: string; title: string; body: string; issuedOn: string },
  by: Actor,
) =>
  call<string>(
    "hr_issue_letter",
    { p_employee: l.employeeId, p_request: l.requestId, p_data: { lang: l.lang, title: l.title, body: l.body, issued_on: l.issuedOn } },
    by,
  );
export const voidLetter = (id: string, by: Actor) => call<null>("hr_void_letter", { p_id: id }, by);

export const clock = (employeeId: string, out: boolean, checked: string, by: Actor) =>
  call<null>("hr_clock", { p_employee: employeeId, p_out: out, p_checked: checked }, by);
export const setAttendance = (employeeId: string, day: string, start: string, end: string, by: Actor) =>
  call<null>("hr_set_attendance", { p_employee: employeeId, p_day: day, p_in: start, p_out: end, p_source: "director" }, by);
export const setPenalty = (
  p: { employeeId: string; day: string; area: string; minutes: number; days: number; status: string; reason: string },
  by: Actor,
) =>
  call<null>(
    "hr_set_penalty",
    { p_employee: p.employeeId, p_day: p.day, p_area: p.area, p_minutes: p.minutes, p_days: p.days, p_status: p.status, p_reason: p.reason },
    by,
  );
export const undoPenalty = (id: string, by: Actor) => call<null>("hr_undo_penalty", { p_id: id }, by);

export const ask = (
  r: { employeeId: string; kind: string; day: string | null; data: Record<string, unknown>; reason: string; limit: number },
  by: Actor,
) =>
  call<string>(
    "hr_ask",
    { p_employee: r.employeeId, p_kind: r.kind, p_day: r.day, p_data: r.data, p_reason: r.reason, p_limit: r.limit },
    by,
  );
/** `as`: the manager's own employee id, or "director". */
export const answerAsk = (id: string, approve: boolean, reply: string, by: Actor, as: string) =>
  call<"request.approved" | "request.rejected" | "request.forwarded">(
    "hr_answer_request",
    { p_id: id, p_approve: approve, p_reply: reply, p_actor_employee: as === "director" ? null : as, p_director: as === "director" },
    by,
  );
export const withdrawAsk = (id: string, employeeId: string, by: Actor) =>
  call<null>("hr_withdraw_request", { p_id: id, p_actor_employee: employeeId }, by);

export const addItem = (employeeId: string, i: { kind: string; label: string; amount: number; month: string; monthly: boolean }, by: Actor) =>
  call<string>("hr_add_item", { p_employee: employeeId, p_data: i }, by);
export const endItem = (id: string, month: string, by: Actor) => call<null>("hr_end_item", { p_id: id, p_month: month }, by);
export const closeLoan = (id: string, by: Actor) => call<null>("hr_close_loan", { p_id: id }, by);
export const fillMonthRows = (month: string, lines: { id: string; items: PayLine[] }[], by: Actor) =>
  call<number>("hr_fill_month", { p_month: month, p_rows: lines }, by);
export const lockMonth = (month: string, by: Actor) => call<null>("hr_lock_month", { p_month: month }, by);

export const saveAsset = (id: string | null, a: Omit<Asset, "id">, by: Actor) =>
  call<string>("hr_save_asset", { p_id: id, p_data: { ...a, bought_on: a.bought } }, by);
export const moveAsset = (assetId: string, employeeId: string | null, day: string, note: string, by: Actor) =>
  call<null>("hr_move_asset", { p_asset: assetId, p_employee: employeeId, p_day: day, p_note: note }, by);
export const setNotice = (n: { id: string | null; title: string; body: string; until: string | null }, by: Actor) =>
  call<null>("hr_set_notice", { p_id: n.id, p_title: n.title, p_body: n.body, p_until: n.until }, by);
