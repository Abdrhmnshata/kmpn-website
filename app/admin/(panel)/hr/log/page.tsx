import { Empty } from "@/components/portal/Bits";
import { SourceErrors } from "@/components/admin/AdminBits";
import { listLog, listPeople } from "@/lib/hr/store";
import { dayTime, logLine } from "@/lib/hr/labels";
import { requireAdmin } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "سجل التعديلات · الموارد البشرية" };

/** Who changed what in HR, newest first. The database only lets rows be added. */
export default async function HrLogPage() {
  await requireAdmin();
  const data = await Promise.all([listLog(200), listPeople()]).catch((err) => {
    console.error("[hr] log:", err instanceof Error ? err.message : err);
    return null;
  });
  if (!data) return <SourceErrors errors={["سجل التعديلات"]} />;
  const [log, people] = data;
  const name = new Map(people.map((p) => [p.id, p.name]));
  if (!log.length) return <Empty>مفيش تعديلات لسه.</Empty>;
  return (
    <section className="card p-card">
      <ul className="p-mini">
        {log.map((r) => (
          <li key={r.id}>
            <span>{logLine(r, r.employee_id ? name.get(r.employee_id) : undefined)}</span>
            <span className="p-meta">
              {r.actor_name || "—"} · {dayTime(r.at)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
