import { Empty } from "@/components/portal/Bits";
import { Card, In, NeedsMore, Pick, Table } from "@/components/hr/Fields";
import { requireAdmin } from "@/lib/admin/auth";
import { DEPARTMENT } from "@/lib/hr/labels";
import { moreReady } from "@/lib/hr/more";
import { REPORTS, buildReport, pickColumns, readQuery } from "@/lib/hr/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "التقارير · الموارد البشرية" };

const MONTHLY = new Set(["attendance", "leaves", "payroll", "penalties"]);

export default async function HrReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  if (!(await moreReady())) return <NeedsMore />;
  const raw = await searchParams;
  const one = (k: string) => (Array.isArray(raw[k]) ? raw[k][0] : raw[k]);
  const q = readQuery({ report: one("report"), from: one("from"), to: one("to"), department: one("department") });
  const full = await buildReport(q);
  // Columns belong to the report they were ticked on.
  const cols = one("of") === q.report ? [raw.col ?? []].flat() : [];
  const report = pickColumns(full, cols);
  const link = new URLSearchParams({ report: q.report, from: q.from, to: q.to, department: q.department, of: q.report });
  cols.forEach((c) => link.append("col", c));

  return (
    <>
      <Card title="اختار التقرير">
        <form method="get" className="h-form" key={link.toString()}>
          <input type="hidden" name="of" value={q.report} />
          <div className="h-fields">
            <Pick label="التقرير" name="report" defaultValue={q.report} options={Object.entries(REPORTS)} />
            <In label="من شهر" name="from" type="month" defaultValue={q.from} />
            <In label="لحد شهر" name="to" type="month" defaultValue={q.to} />
            <Pick label="القسم" name="department" defaultValue={q.department} empty="كل الأقسام" options={Object.entries(DEPARTMENT)} />
          </div>
          {MONTHLY.has(q.report) ? null : <p className="p-meta">التقرير ده بيعرض الوضع دلوقتي، والشهور مش بتفرق معاه.</p>}
          <details className="h-undo">
            <summary className="p-link">اختار الأعمدة</summary>
            <div className="a-checks">
              {full.columns.map((c, i) => (
                <label key={c} className="a-check">
                  <input type="checkbox" name="col" value={i} defaultChecked={!cols.length || cols.includes(String(i))} />
                  <span>{c}</span>
                </label>
              ))}
            </div>
          </details>
          <div className="h-answer">
            <button type="submit" className="btn-primary p-submit h-btn">
              اعرض
            </button>
            <a href={`/admin/hr-export?${link}`} className="btn-outline p-submit h-btn" download>
              نزّل CSV
            </a>
          </div>
        </form>
      </Card>
      <Card title={REPORTS[q.report]} note={`${report.rows.length} سطر`}>
        {report.rows.length ? (
          <Table
            head={report.columns}
            rows={report.rows.map((r) => r.map((c) => (typeof c === "number" ? c.toLocaleString("en-US") : <bdi key="c">{c || "—"}</bdi>)))}
          />
        ) : (
          <Empty>مفيش بيانات في الفترة دي.</Empty>
        )}
      </Card>
    </>
  );
}
