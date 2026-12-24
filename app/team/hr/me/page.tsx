import Link from "next/link";
import { signOut } from "@/app/auth-actions";
import { addMyDocument, myUpload } from "@/app/team/hr/more-actions";
import { Empty } from "@/components/portal/Bits";
import { Act } from "@/components/hr/Act";
import { Card, FileIn, Fold, In, Pick } from "@/components/hr/Fields";
import { DocList } from "@/components/hr/MoreParts";
import { missingPapers } from "@/lib/hr/alerts";
import { DOC_KIND, fullDate } from "@/lib/hr/labels";
import { currentRules, listAssets, listDocuments, listLetters, listMoves, moreReady } from "@/lib/hr/more";
import { today } from "@/lib/hr/types";
import { Face, Facts } from "@/components/hr/HrParts";
import { requireEmployee } from "@/lib/hr/me";
import { contractLabel, departmentLabel, shortDate } from "@/lib/hr/labels";

export default async function MyFilePage() {
  const { person: p, people } = await requireEmployee();
  const manager = people.find((x) => x.id === p.managerId);
  return (
    <>
      <header className="e-who">
        <Face name={p.name} big me />
        <div className="p-head">
          <h1>{p.name}</h1>
          <p>{[p.position, p.department && `قسم ${departmentLabel(p.department)}`].filter(Boolean).join("، ")}</p>
        </div>
      </header>
      <div className="e-cols">
        <section className="card p-card">
          <h2 className="e-h2">شغلك</h2>
          <Facts
            rows={[
              ["المدير المباشر", manager?.name ?? "المدير العام"],
              ["التعاقد", contractLabel(p.contract)],
              ["معانا من", p.start ? `${shortDate(p.start)} ${p.start.slice(0, 4)}` : "—"],
              ["الإجازة الأسبوعية", "الجمعة والسبت"],
            ]}
          />
        </section>
        <section className="card p-card">
          <h2 className="e-h2">بياناتك</h2>
          <Facts
            rows={[
              ["الموبايل", <span key="p" dir="ltr">{p.phone || "—"}</span>],
              ["الإيميل", <span key="e" dir="ltr">{p.email}</span>],
              ["عيد الميلاد", shortDate(p.birthday)],
            ]}
          />
          <p className="p-meta">لو فيه حاجة غلط كلّم الإدارة تعدّلها.</p>
        </section>
      </div>
      {(await moreReady()) ? <MyPapers id={p.id} /> : null}
      <form action={signOut}>
        <button type="submit" className="btn-outline p-submit h-btn">
          تسجيل الخروج
        </button>
      </form>
    </>
  );
}

/** My papers, letters, and what I hold of the company's. */
async function MyPapers({ id }: { id: string }) {
  const [docs, letters, moves, assets, rules] = await Promise.all([listDocuments(), listLetters(id), listMoves(), listAssets(), currentRules()]);
  const missing = missingPapers(id, rules, docs);
  const issued = letters.filter((l) => !l.voided);
  const held = moves.filter((m) => m.employeeId === id && !m.returned);
  return (
    <>
      <Card title="مستنداتك" note={missing.length ? `ناقص: ${missing.join("، ")}` : undefined}>
        <DocList docs={docs.filter((d) => d.employeeId === id)} today={today()} />
        <Fold title="+ ارفع مستند">
          <Act action={addMyDocument} upload={myUpload} buttons={[{ label: "ارفع" }]} reset>
            <div className="h-fields">
              <Pick label="النوع" name="kind" options={Object.entries(DOC_KIND).filter(([k]) => k !== "receipt")} empty="اختار…" defaultValue="" required />
              <FileIn label="الملف (PDF أو صورة، لحد 10 ميجا)" required />
              <In label="بينتهي يوم" name="expires" type="date" />
            </div>
            <p className="p-meta">بيشوفه المدير العام وانت بس. لو رفعت حاجة بالغلط كلّم الإدارة تحذفها.</p>
          </Act>
        </Fold>
      </Card>
      <div className="e-cols">
        <Card title="خطاباتك" note={<Link href="/team/hr/ask?kind=letter" className="p-link">اطلب خطاب ←</Link>}>
          {issued.length ? (
            <ul className="hx-lines">
              {issued.map((l) => (
                <li key={l.id}>
                  <Link href={`/team/hr/letters/${l.id}`} className="p-link">
                    {l.title}
                  </Link>
                  <span className="p-meta">{fullDate(l.issuedOn)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>لسه مفيش.</Empty>
          )}
        </Card>
        {held.length ? (
          <Card title="معاك من الشركة">
            <ul className="hx-lines">
              {held.map((m) => (
                <li key={m.id}>
                  <span>{assets.find((a) => a.id === m.assetId)?.name}</span>
                  <span className="p-meta">من {fullDate(m.given)}</span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
    </>
  );
}
