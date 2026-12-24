import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/portal/Bits";
import { Act } from "@/components/hr/Act";
import { FileIn, In, L, Num, Pick } from "@/components/hr/Fields";
import { myUpload, sendRequest } from "@/app/team/hr/more-actions";
import { spell } from "@/lib/hr/attendance";
import { REQUEST_KIND } from "@/lib/hr/labels";
import { requireEmployee } from "@/lib/hr/me";
import { currentRules, listRequests, listTemplates, moreReady } from "@/lib/hr/more";
import { addDays, thisMonth, today } from "@/lib/hr/types";

const KINDS = ["permission", "correction", "overtime", "expense", "loan", "letter"];

/** Asking for anything that is not a leave. */
export default async function AskPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const me = await requireEmployee();
  if (!(await moreReady())) notFound();
  const { kind: asked = "" } = await searchParams;
  const kind = KINDS.includes(asked) ? asked : "permission";
  const [rules, requests, templates] = await Promise.all([currentRules(), listRequests(), kind === "letter" ? listTemplates() : []]);
  const now = today();
  const used = requests
    .filter((r) => r.employeeId === me.person.id && r.kind === "permission" && (r.status === "Pending" || r.status === "Approved") && r.day?.startsWith(thisMonth()))
    .reduce((s, r) => s + Number(r.data.minutes || 0), 0);
  const manager = me.people.find((p) => p.id === me.person.managerId)?.name;
  const toDirector = ["expense", "loan", "letter"].includes(kind) || !manager;
  const letters = templates.filter((t) => t.active && t.requestable);

  return (
    <>
      <PageHead title="طلب جديد" lead={`هيروح لـ ${toDirector ? "المدير العام" : kind === "overtime" ? `${manager}، وبعده المدير العام` : manager}`} />
      <nav className="work-chips" aria-label="نوع الطلب">
        <Link href="/team/hr/new" className="work-chip">
          إجازة
        </Link>
        {KINDS.map((k) => (
          <Link key={k} href={`/team/hr/ask?kind=${k}`} className="work-chip" aria-current={k === kind ? "page" : undefined}>
            {REQUEST_KIND[k]}
          </Link>
        ))}
      </nav>
      <section className="card p-card">
        <Act key={kind} action={sendRequest} upload={kind === "expense" ? myUpload : undefined} hidden={{ kind }} buttons={[{ label: "ابعت الطلب" }]} reset>
          <div className="h-fields">
            {kind === "correction" ? (
              <>
                <In label="اليوم" name="day" type="date" min={addDays(now, -31)} max={now} required />
                <In label="حضرت" name="in" type="time" required />
                <In label="انصرفت" name="out" type="time" />
              </>
            ) : kind === "permission" ? (
              <>
                <In label="اليوم" name="day" type="date" min={addDays(now, -7)} max={addDays(now, 60)} defaultValue={now} required />
                <Pick label="محتاج إيه" name="when" options={[["late", "أتأخر"], ["early", "أمشي بدري"]]} />
                <Pick
                  label="المدة"
                  name="minutes"
                  defaultValue="60"
                  options={[30, 60, 90, 120, 180, 240].filter((n) => n <= Math.max(60, rules.permission)).map((n) => [String(n), spell(n)] as const)}
                />
              </>
            ) : kind === "overtime" ? (
              <>
                <In label="اليوم" name="day" type="date" min={addDays(now, -31)} max={now} defaultValue={now} required />
                <Num label="عدد الساعات" name="hours" required />
              </>
            ) : kind === "expense" ? (
              <>
                <In label="على إيه" name="label" required maxLength={120} dir="auto" />
                <Num label="المبلغ (ج.م)" name="amount" required />
                <FileIn label="صورة الإيصال" />
              </>
            ) : kind === "loan" ? (
              <>
                <Num label="المبلغ (ج.م)" name="amount" required />
                <Num label="عدد الأقساط الشهرية" name="installments" required />
                <In label="أول شهر خصم" name="month" type="month" min={thisMonth()} defaultValue={thisMonth()} required />
              </>
            ) : (
              <>
                <Pick label="الخطاب" name="template" options={letters.map((t) => [t.id, `${t.title}${t.lang === "en" ? " (English)" : ""}`] as const)} />
                <In label="موجّه إلى" name="destination" required maxLength={200} dir="auto" placeholder="اسم البنك أو السفارة" />
              </>
            )}
          </div>
          <L label={kind === "correction" || kind === "overtime" ? (kind === "overtime" ? "اشتغلت على إيه" : "السبب") : "ملاحظة (اختياري)"} wide>
            <textarea name="reason" className="field" rows={3} dir="auto" required={kind === "correction" || kind === "overtime"} />
          </L>
          {kind === "permission" ? (
            <p className="p-meta">
              المسموح {spell(rules.permission)} في الشهر، واستخدمت {spell(used)}.
            </p>
          ) : null}
          {kind === "expense" ? <p className="p-meta">لو اتوافق عليه، المبلغ بينزل مع المرتب.</p> : null}
        </Act>
      </section>
      <Link href="/team/hr/requests" className="p-link">
        كل طلباتي ←
      </Link>
    </>
  );
}
