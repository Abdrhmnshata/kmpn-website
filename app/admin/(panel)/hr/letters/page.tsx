import Link from "next/link";
import { Empty, Status } from "@/components/portal/Bits";
import { Act } from "@/components/hr/Act";
import { Card, Check, Fold, In, L, NeedsMore, Pick, Sure } from "@/components/hr/Fields";
import { cancelLetter, issue, saveLetterTemplate } from "@/app/admin/hr-more-actions";
import { requireAdmin } from "@/lib/admin/auth";
import { fullDate } from "@/lib/hr/labels";
import { LETTER_VARS, fillLetter, letterValues, missingIn } from "@/lib/hr/letters";
import { currentRules, listDetails, listLetters, listRequests, listTemplates, moreReady, type Template } from "@/lib/hr/more";
import { listTeam } from "@/lib/hr/store";
import { today } from "@/lib/hr/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "الخطابات · الموارد البشرية" };

type Q = { employee?: string; template?: string; to?: string; details?: string; request?: string };

function TemplateForm({ t }: { t?: Template }) {
  return (
    <Act action={saveLetterTemplate} hidden={t ? { id: t.id } : {}} buttons={[{ label: "احفظ القالب", outline: Boolean(t) }]} reset={!t}>
      <div className="h-fields">
        <In label="العنوان" name="title" defaultValue={t?.title} required dir="auto" />
        <Pick label="اللغة" name="lang" defaultValue={t?.lang ?? "ar"} options={[["ar", "عربي"], ["en", "English"]]} />
      </div>
      <L label="النص" wide>
        <textarea name="body" className="field" rows={10} defaultValue={t?.body} dir={t?.lang === "en" ? "ltr" : "rtl"} required />
      </L>
      <Check name="requestable" label="الموظف يقدر يطلبه من صفحته" on={t?.requestable} />
      <Check name="active" label="شغّال" on={t?.active ?? true} />
    </Act>
  );
}

/** Preparing a letter from a template, what has been issued, and the templates themselves. */
export default async function HrLettersPage({ searchParams }: { searchParams: Promise<Q> }) {
  await requireAdmin();
  if (!(await moreReady())) return <NeedsMore />;
  const [q, team, details, templates, letters, requests, rules] = await Promise.all([
    searchParams,
    listTeam(),
    listDetails(),
    listTemplates(),
    listLetters(),
    listRequests(),
    currentRules(),
  ]);
  const request = requests.find((r) => r.id === q.request && r.kind === "letter" && r.status === "Pending");
  const person = team.find((e) => e.id === (request?.employeeId ?? q.employee));
  const template = templates.find((t) => t.id === (q.template ?? request?.data.template));
  const to = q.to ?? String(request?.data.destination ?? "");
  const name = (id: string) => team.find((e) => e.id === id)?.name ?? "—";
  const active = templates.filter((t) => t.active);

  let body = "";
  if (person && template) {
    const d = details.get(person.id);
    const filled = fillLetter(
      template.body,
      letterValues({
        person,
        lang: template.lang,
        rules,
        destination: to,
        details: q.details ?? "",
        nationalId: d?.nationalId ?? "",
        end: d?.end ?? null,
        salary: person.salary,
        manager: team.find((e) => e.id === person.managerId)?.name ?? (template.lang === "ar" ? rules.company.signatory : rules.company.signatoryEn),
      }),
    );
    const signed = template.lang === "ar" ? rules.company.signatory : rules.company.signatoryEn;
    body = [filled, [signed, rules.company[template.lang]].filter(Boolean).join("\n")].filter(Boolean).join("\n\n");
  }
  const missing = missingIn(body);

  return (
    <>
      {!rules.company.ar ? (
        <div className="p-banner h-banner">
          <strong>اسم الشركة الرسمي ناقص.</strong> اكتبه من{" "}
          <Link href="/admin/hr/settings" className="p-link">
            الإعدادات
          </Link>{" "}
          زي ما هو في السجل التجاري، لأن الخطاب مش بيصدر من غيره.
        </div>
      ) : null}
      <Card title="خطاب جديد" note={request ? `بناءً على طلب ${name(request.employeeId)}` : undefined}>
        <form className="h-form" method="get">
          {request ? <input type="hidden" name="request" value={request.id} /> : null}
          <div className="h-fields">
            {request ? null : (
              <Pick label="الموظف" name="employee" required empty="اختار…" defaultValue={person?.id ?? ""} options={team.map((e) => [e.id, e.name] as const)} />
            )}
            <Pick
              key={template?.id}
              label="القالب"
              name="template"
              required
              empty="اختار…"
              defaultValue={template?.id ?? ""}
              options={active.map((t) => [t.id, `${t.title}${t.lang === "en" ? " (English)" : ""}`] as const)}
            />
            <In label="موجّه إلى" name="to" defaultValue={to} dir="auto" placeholder="بنك، سفارة…" />
            <In label="تفاصيل (للإنذار)" name="details" defaultValue={q.details} dir="auto" />
          </div>
          <div className="h-answer">
            <button type="submit" className="btn-outline p-submit h-btn">
              جهّز النص
            </button>
          </div>
        </form>
        {person && template ? (
          <Act
            key={`${person.id}${template.id}${body.length}`}
            action={issue}
            hidden={{ employee: person.id, lang: template.lang, ...(request ? { request: request.id } : {}) }}
            buttons={[{ label: "أصدر الخطاب" }]}
          >
            {missing.length ? <p className="e-warn">ناقص: {missing.join("، ")}. كمّلها من ملف الموظف أو الإعدادات، أو اكتبها هنا في النص.</p> : null}
            {template.lang === "en" ? <p className="p-meta">الأسماء والوظايف متسجّلة بالعربي؛ اكتبها بالإنجليزي في النص زي ما هي في الباسبور قبل ما تصدره.</p> : null}
            <div className="h-fields">
              <In label="العنوان" name="title" defaultValue={template.title} required dir="auto" />
              <In label="تاريخ الإصدار" name="issuedOn" type="date" defaultValue={today()} required />
            </div>
            <L label="النص النهائي" wide>
              <textarea name="body" className="field hx-letter" defaultValue={body} dir={template.lang === "en" ? "ltr" : "rtl"} required />
            </L>
          </Act>
        ) : null}
      </Card>

      <Card title="اللي صدر">
        {letters.length ? (
          <div className="e-lines">
            {letters.map((l) => (
              <div key={l.id} className="e-ask">
                <Link href={`/admin/hr/letters/${l.id}`} className="e-line-main">
                  <strong>
                    {name(l.employeeId)}: {l.title}
                  </strong>
                  <span className="p-meta">
                    <bdi>KMPN-{l.no}</bdi> · {fullDate(l.issuedOn)}
                  </span>
                </Link>
                {l.voided ? (
                  <Status label="ملغي" tone="off" />
                ) : (
                  <Sure label="إلغاء">
                    <Act action={cancelLetter} hidden={{ id: l.id }} className="h-answer" buttons={[{ label: "ألغي الخطاب", outline: true }]} />
                  </Sure>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Empty>لسه مفيش خطابات صدرت.</Empty>
        )}
      </Card>

      <Fold title={`القوالب (${templates.length})`}>
        <p className="p-meta">
          الأسماء اللي بين الأقواس بتتملي لوحدها:{" "}
          {Object.entries(LETTER_VARS).map(([k, label], i) => (
            <span key={k}>
              {i ? "، " : ""}
              {label} <code dir="ltr">{`{${k}}`}</code>
            </span>
          ))}
          .
        </p>
        <div className="e-lines">
          {templates.map((t) => (
            <details key={t.id} className="e-ask">
              <summary className="p-link">
                {t.title}
                {t.active ? "" : " (موقوف)"}
              </summary>
              <TemplateForm t={t} />
            </details>
          ))}
          <details className="e-ask">
            <summary className="p-link">+ قالب جديد</summary>
            <TemplateForm />
          </details>
        </div>
      </Fold>
    </>
  );
}
