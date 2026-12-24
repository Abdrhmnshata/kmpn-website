import "server-only";
import { notionQuery, type NotionPage, type NotionProp } from "@/lib/portal/notion";
import {
  CONTRACTS,
  EMPLOYEE_STATUSES,
  LEAVE_TYPES,
  TRANSFERS,
  workingDays,
} from "./types";

/**
 * The old HR databases in Notion ("KMPN HR"), read only for the one-time copy
 * into Supabase (hr_import in supabase/migrations/0003_hr.sql). Nothing here
 * writes, so Notion stays as it was after the copy.
 */

const DS = {
  team: process.env.NOTION_HR_TEAM_DS ?? "421c45aa-cc37-8119-964a-000ba08cb031",
  leaves: process.env.NOTION_HR_LEAVES_DS ?? "421c45aa-cc37-8128-aff0-000bf0c2dc0f",
  payroll: process.env.NOTION_HR_PAYROLL_DS ?? "421c45aa-cc37-8196-910a-000b1dbc5f33",
};

const NOTION_LEAVE_STATUSES = ["Pending", "Approved", "Rejected"] as const;

function prop(page: NotionPage, name: string): NotionProp | undefined {
  if (name === "title") return Object.values(page.properties).find((p) => p.type === "title");
  const key = Object.keys(page.properties).find((k) => k.trim() === name);
  return key ? page.properties[key] : undefined;
}

const text = (p?: NotionProp) =>
  (p?.title ?? p?.rich_text ?? [])
    .map((t) => t.plain_text)
    .join("")
    .trim();
const choice = (p?: NotionProp) => p?.select?.name ?? p?.status?.name ?? "";
const num = (p?: NotionProp) => (typeof p?.number === "number" ? p.number : 0);
const day = (p?: NotionProp) => p?.date?.start?.slice(0, 10) ?? null;
const pick = <T extends string>(list: readonly T[], raw: string, fallback: T): T =>
  (list as readonly string[]).includes(raw) ? (raw as T) : fallback;

const bare = (id: string | undefined) => (id ?? "").replace(/-/g, "");

/** Everything in the shape hr_import takes, plus the rows that cannot be copied and why. */
export async function readNotionHr() {
  // One after the other: the live portal shares this token's rate limit.
  const team = await notionQuery(DS.team);
  const leaves = await notionQuery(DS.leaves);
  const payroll = await notionQuery(DS.payroll);
  const skipped: string[] = [];

  const people = team.map((row) => ({
    notion_id: bare(row.id),
    name: text(prop(row, "title")) || "بدون اسم",
    position: text(prop(row, "Position")),
    department: choice(prop(row, "Department")),
    status: pick(EMPLOYEE_STATUSES, choice(prop(row, "Status")), "Active"),
    start_date: day(prop(row, "Start date")),
    birthday: day(prop(row, "Birthday")),
    phone: (prop(row, "Phone") as { phone_number?: string | null } | undefined)?.phone_number ?? "",
    email: (prop(row, "Email")?.email ?? "").trim().toLowerCase(),
    contract: pick(["", ...CONTRACTS], choice(prop(row, "Contract")), ""),
    leave_set: typeof prop(row, "Annual leave")?.number === "number" ? num(prop(row, "Annual leave")) : null,
    salary: Math.max(0, num(prop(row, "Base salary"))),
    bank: text(prop(row, "Bank")),
    notes: text(prop(row, "Notes")),
  }));
  const known = new Set(people.map((p) => p.notion_id));

  // An address on two people could open one's page for the other: neither keeps it.
  const times = new Map<string, number>();
  for (const p of people) if (p.email) times.set(p.email, (times.get(p.email) ?? 0) + 1);
  for (const p of people) {
    if ((times.get(p.email) ?? 0) > 1) {
      skipped.push(`إيميل ${p.name} (مكرر عند حد تاني)`);
      p.email = "";
    }
  }

  const leaveRows = leaves.flatMap((row) => {
    const dates = prop(row, "Dates")?.date;
    const start = dates?.start?.slice(0, 10);
    const end = dates?.end?.slice(0, 10) ?? start;
    const employee = bare(prop(row, "Employee")?.relation?.[0]?.id);
    if (!start || !end || end < start || !known.has(employee)) {
      skipped.push(`إجازة «${text(prop(row, "title")) || "بدون عنوان"}» (ناقصها ${known.has(employee) ? "تاريخ سليم" : "الموظف"})`);
      return [];
    }
    return [
      {
        notion_id: bare(row.id),
        employee,
        type: pick(LEAVE_TYPES, choice(prop(row, "Type")), "Annual"),
        start_date: start,
        end_date: end,
        days: Math.max(0, num(prop(row, "Days"))) || workingDays(start, end),
        status: pick(NOTION_LEAVE_STATUSES, choice(prop(row, "Status")), "Pending"),
        reason: text(prop(row, "Reason")),
        reply: text(prop(row, "Reply")),
        created_at: row.created_time,
      },
    ];
  });

  const seen = new Set<string>();
  const payrollRows = payroll.flatMap((row) => {
    const employee = bare(prop(row, "Employee")?.relation?.[0]?.id);
    const month = text(prop(row, "Month"));
    const key = `${employee} ${month}`;
    const why = !known.has(employee) ? "ناقصه الموظف" : !/^\d{4}-\d{2}$/.test(month) ? "الشهر مش مظبوط" : seen.has(key) ? "مكرر" : "";
    if (why) {
      skipped.push(`سطر مرتب «${text(prop(row, "title")) || "بدون عنوان"}» (${why})`);
      return [];
    }
    seen.add(key);
    return [
      {
        notion_id: bare(row.id),
        employee,
        month,
        base: num(prop(row, "Base")),
        bonus: num(prop(row, "Bonus")),
        overtime: num(prop(row, "Overtime")),
        penalty_days: num(prop(row, "Penalty days")),
        deductions: num(prop(row, "Deductions")),
        final: choice(prop(row, "Status")) === "Final",
        transfer: pick(TRANSFERS, choice(prop(row, "Transfer")), "Not started"),
        notes: text(prop(row, "Notes")),
      },
    ];
  });

  return { data: { people, leaves: leaveRows, payroll: payrollRows }, skipped };
}
