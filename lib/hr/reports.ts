import "server-only";
import { penaltyDays } from "./attendance";
import { hrSnapshot, isCurrent } from "./data";
import { AREA, ASSET_STATUS, EMPLOYEE_STATUS, LEAVE_STATUS, LEAVE_TYPE, TRANSFER, contractLabel, departmentLabel } from "./labels";
import { listAssets, listDetails, listLoans, listMoves, listPenalties } from "./more";
import { judgeMonth } from "./month";
import { eachMonth, loanPaid } from "./pay";
import { DEPARTMENTS, thisMonth, today } from "./types";

/** The reports on /admin/hr/reports, as rows for the page and the CSV alike. */

export const REPORTS: Record<string, string> = {
  team: "الفريق",
  attendance: "الحضور",
  leaves: "الإجازات",
  payroll: "المرتبات",
  penalties: "الجزاءات",
  loans: "السلف",
  assets: "الأصول",
};

type Cell = string | number;
export type Report = { key: string; columns: string[]; rows: Cell[][] };
export type ReportQuery = { report: string; from: string; to: string; department: string };

const isMonth = (v: string | undefined): v is string => /^\d{4}-(0[1-9]|1[0-2])$/.test(v ?? "");

export function readQuery(q: Record<string, string | undefined>): ReportQuery {
  const from = isMonth(q.from) ? q.from : thisMonth();
  const to = isMonth(q.to) && q.to >= from ? q.to : from;
  return {
    report: q.report && Object.hasOwn(REPORTS, q.report) ? q.report : "team",
    from,
    to,
    department: (DEPARTMENTS as readonly string[]).includes(q.department ?? "") ? q.department! : "",
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export async function buildReport(q: ReportQuery): Promise<Report> {
  const hr = await hrSnapshot({ payroll: q.report === "payroll" || q.report === "loans" });
  if (hr.errors.length) throw new Error(`could not read: ${hr.errors.join(", ")}`);
  const people = hr.team.filter((e) => !q.department || e.department === q.department);
  const who = new Map(people.map((e) => [e.id, e]));
  const months = eachMonth(q.from, q.to);
  const inMonths = (day: string) => day.slice(0, 7) >= q.from && day.slice(0, 7) <= q.to;
  const make = (columns: string[], rows: Cell[][]): Report => ({ key: q.report, columns, rows });

  switch (q.report) {
    case "attendance": {
      const all = await Promise.all(months.filter((m) => m <= thisMonth()).map(async (m) => ({ m, ...(await judgeMonth(m, people.filter(isCurrent), hr.leaves, hr.holidays)) })));
      return make(
        ["الشهر", "الاسم", "القسم", "أيام حضور", "مرات تأخير", "دقايق تأخير", "أيام غياب", "ساعات شغل", "أيام جزاء معتمدة"],
        all.flatMap(({ m, rows, penalties, rules }) =>
          rows.map((r) => [
            m,
            r.person.name,
            departmentLabel(r.person.department),
            r.here,
            r.late,
            r.lateMinutes,
            r.absent,
            r2(r.worked / 60),
            penaltyDays(r.person.id, m, penalties, rules.cap).total,
          ]),
        ),
      );
    }
    case "leaves":
      return make(
        ["الاسم", "القسم", "النوع", "من", "لحد", "أيام", "الحالة"],
        hr.leaves
          .filter((l) => who.has(l.employeeId) && l.start.slice(0, 7) <= q.to && l.end.slice(0, 7) >= q.from)
          .map((l) => {
            const p = who.get(l.employeeId)!;
            return [p.name, departmentLabel(p.department), LEAVE_TYPE[l.type], l.start, l.end, l.days, LEAVE_STATUS[l.status][0]];
          }),
      );
    case "payroll":
      return make(
        ["الشهر", "الاسم", "القسم", "البنك", "الأساسي", "بونص", "أوفرتايم", "بدلات ومكافآت", "أيام جزاء", "أيام بدون مرتب", "خصومات", "تأمينات", "ضريبة", "الصافي", "التحويل"],
        hr.payroll
          .filter((r) => who.has(r.employeeId) && r.month >= q.from && r.month <= q.to)
          .map((r) => {
            const p = who.get(r.employeeId)!;
            const plus = r.items.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0);
            const minus = r.items.filter((l) => l.amount < 0).reduce((s, l) => s - l.amount, 0);
            return [r.month, p.name, departmentLabel(p.department), p.bank, r.base, r.bonus, r.overtime, r2(plus), r.penaltyDays, r.unpaidDays, r2(r.deductions + minus), r.insurance, r.tax, r.net, TRANSFER[r.transfer][0]];
          }),
      );
    case "penalties":
      return make(
        ["اليوم", "الاسم", "القسم", "السبب", "دقايق", "أيام", "القرار", "ملاحظة", "بواسطة"],
        (await listPenalties())
          .filter((p) => who.has(p.employeeId) && inMonths(p.day))
          .map((p) => {
            const e = who.get(p.employeeId)!;
            return [p.day, e.name, departmentLabel(e.department), AREA[p.area], p.minutes, p.days, p.status === "Approved" ? "معتمد" : "معفي", p.reason, p.decidedBy];
          }),
      );
    case "loans":
      return make(
        ["الاسم", "القسم", "المبلغ", "الأقساط", "من شهر", "اتخصم", "الباقي", "الحالة"],
        (await listLoans())
          .filter((l) => who.has(l.employeeId))
          .map((l) => {
            const p = who.get(l.employeeId)!;
            const paid = r2(loanPaid(l, hr.payroll));
            return [p.name, departmentLabel(p.department), l.amount, l.installments, l.startMonth, paid, r2(l.amount - paid), l.status === "Active" ? "شغّالة" : "مقفولة"];
          }),
      );
    case "assets": {
      const [assets, moves] = await Promise.all([listAssets(), listMoves()]);
      const all = new Map(hr.team.map((e) => [e.id, e]));
      return make(
        ["الأصل", "النوع", "الماركة", "الموديل", "الرقم التسلسلي", "الحالة", "مع مين", "من يوم", "اتشترى"],
        assets
          .map((a) => ({ a, open: moves.find((m) => m.assetId === a.id && !m.returned) }))
          .filter(({ open }) => !q.department || (open && who.has(open.employeeId)))
          .map(({ a, open }) => [a.name, a.kind, a.brand, a.model, a.serial, ASSET_STATUS[a.status][0], open ? (all.get(open.employeeId)?.name ?? "") : "", open?.given ?? "", a.bought ?? ""]),
      );
    }
    default: {
      const details = await listDetails();
      return make(
        ["الاسم", "الوظيفة", "القسم", "الحالة", "التعاقد", "من", "الموبايل", "الإيميل", "الرقم القومي", "الرقم التأميني", "الأساسي", "رصيد الإجازات"],
        people.map((e) => [
          e.name,
          e.position,
          departmentLabel(e.department),
          EMPLOYEE_STATUS[e.status]?.[0] ?? e.status,
          contractLabel(e.contract),
          e.start ?? "",
          e.phone,
          e.email,
          details.get(e.id)?.nationalId ?? "",
          details.get(e.id)?.insuranceNo ?? "",
          e.salary,
          hr.balanceOf(e) ?? "",
        ]),
      );
    }
  }
}

/** Keeps the columns asked for; none asked for means all. */
export function pickColumns(r: Report, cols: string[]): Report {
  const keep = cols.map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < r.columns.length);
  if (!keep.length) return r;
  return { ...r, columns: keep.map((i) => r.columns[i]), rows: r.rows.map((row) => keep.map((i) => row[i])) };
}

/** For Excel: a BOM so Arabic reads right, and nothing that would run as a formula. */
export function toCsv(r: Report) {
  const cell = (v: Cell) => {
    const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\ufeff" + [r.columns, ...r.rows].map((row) => row.map(cell).join(",")).join("\r\n");
}

export const reportFile = (q: ReportQuery) => `kmpn-${q.report}-${q.report === "team" || q.report === "assets" || q.report === "loans" ? today() : q.from === q.to ? q.from : `${q.from}_${q.to}`}.csv`;
