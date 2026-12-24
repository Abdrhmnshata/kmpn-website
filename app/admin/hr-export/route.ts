import { requireAdmin } from "@/lib/admin/auth";
import { buildReport, pickColumns, readQuery, reportFile, toCsv } from "@/lib/hr/reports";

export const dynamic = "force-dynamic";

/** A report from /admin/hr/reports as a file. For the director only. */
export async function GET(request: Request) {
  await requireAdmin({ strict: true });
  const p = new URL(request.url).searchParams;
  const q = readQuery(Object.fromEntries(p));
  const report = pickColumns(await buildReport(q), p.getAll("col"));
  return new Response(toCsv(report), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${reportFile(q)}"`,
      "cache-control": "no-store",
    },
  });
}
