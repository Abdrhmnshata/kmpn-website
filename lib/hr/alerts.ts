import { DOC_KIND, fullDate } from "./labels";
import type { Doc } from "./more";
import type { MonthRow } from "./month";
import type { Rules } from "./rules";
import { addDays, type Person } from "./types";

/** What the director asked to be told about, worked out fresh on every visit. It only tells: nothing changes by itself. */

export type AlertLine = { personId: string; text: string };

/** Probation is three months in the Labour Law. */
function probationEnd(start: string) {
  const [y, m, d] = start.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 2, 0)).getUTCDate();
  return new Date(Date.UTC(y, m + 1, Math.min(d, last))).toISOString().slice(0, 10);
}

export function alertsNow(x: {
  rules: Rules;
  people: readonly Person[];
  docs: readonly Doc[];
  month: readonly MonthRow[];
  overtime: (id: string) => number;
  today: string;
}): AlertLine[] {
  const out: AlertLine[] = [];
  const name = new Map(x.people.map((p) => [p.id, p.name]));
  for (const { metric, value } of x.rules.alerts) {
    if (metric === "late" || metric === "absent") {
      for (const r of x.month) {
        const n = metric === "late" ? r.late : r.absent;
        if (n >= value) out.push({ personId: r.person.id, text: `${r.person.name}: ${metric === "late" ? "تأخير" : "غياب"} ${n} مرات الشهر ده` });
      }
    } else if (metric === "overtime") {
      for (const p of x.people) {
        const hours = x.overtime(p.id) / 60;
        if (hours >= value) out.push({ personId: p.id, text: `${p.name}: ${Math.round(hours * 10) / 10} ساعة أوفرتايم الشهر ده` });
      }
    } else if (metric === "document") {
      const until = addDays(x.today, value);
      for (const d of x.docs) {
        if (!d.expires || d.expires > until || !name.has(d.employeeId)) continue;
        // A newer copy of the same paper settles it.
        if (x.docs.some((n) => n.employeeId === d.employeeId && n.kind === d.kind && (!n.expires || n.expires > d.expires!))) continue;
        out.push({
          personId: d.employeeId,
          text: `${name.get(d.employeeId)}: ${DOC_KIND[d.kind] ?? "مستند"} ${d.expires < x.today ? "انتهى" : "هينتهي"} ${fullDate(d.expires)}`,
        });
      }
    } else if (metric === "probation") {
      for (const p of x.people) {
        if (!p.start || p.start > x.today) continue;
        const end = probationEnd(p.start);
        if (end >= x.today && end <= addDays(x.today, value)) out.push({ personId: p.id, text: `${p.name}: فترة الاختبار بتخلص ${fullDate(end)}` });
      }
    }
  }
  return out;
}

/** The papers someone still has to hand in. */
export const missingPapers = (id: string, rules: Rules, docs: readonly Doc[]) =>
  rules.papers.filter((k) => !docs.some((d) => d.employeeId === id && d.kind === k)).map((k) => DOC_KIND[k]);
