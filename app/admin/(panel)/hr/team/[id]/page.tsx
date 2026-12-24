import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, Status } from "@/components/portal/Bits";
import { SourceErrors } from "@/components/admin/AdminBits";
import { Act } from "@/components/hr/Act";
import { Card, FileIn, Fold, In, NeedsMore, Num, Pick, Sure } from "@/components/hr/Fields";
import { Face, Facts } from "@/components/hr/HrParts";
import { DocList } from "@/components/hr/MoreParts";
import { addStaffDocument, deleteDocument, saveOfficial, staffUpload } from "@/app/admin/hr-more-actions";
import { requireAdmin } from "@/lib/admin/auth";
import { missingPapers } from "@/lib/hr/alerts";
import { hrSnapshot } from "@/lib/hr/data";
import { DOC_KIND, EMPLOYEE_STATUS, contractLabel, departmentLabel, egp, fullDate, monthLabel, tenure } from "@/lib/hr/labels";
import { currentRules, listAssets, listDetails, listDocuments, listLetters, listLoans, listMoves, moreReady } from "@/lib/hr/more";
import { loanPaid } from "@/lib/hr/pay";

export const dynamic = "force-dynamic";
export const metadata = { title: "ملف موظف · الموارد البشرية" };

/** Everything on one person: papers, official details, letters, assets, loans and pay. */
export default async function HrPersonPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const [{ id }, hr, ready] = await Promise.all([params, hrSnapshot(), moreReady()]);
  const e = hr.employee(id);
  if (!e) {
    if (hr.errors.length) return <SourceErrors errors={hr.errors} />;
    notFound();
  }
  const head = (
    <header className="e-who">
      <Face name={e.name} big />
      <div className="p-head">
        <h2 className="e-h2">{e.name}</h2>
        <p>{[e.position, departmentLabel(e.department)].filter(Boolean).join("، ")}</p>
      </div>
      <Status label={EMPLOYEE_STATUS[e.status]?.[0] ?? e.status} tone={EMPLOYEE_STATUS[e.status]?.[1] ?? "off"} />
      <Link href="/admin/hr/team" className="p-link">
        كل الفريق ←
      </Link>
    </header>
  );
  if (!ready)
    return (
      <>
        {head}
        <NeedsMore />
      </>
    );
  const [details, docs, letters, assets, moves, loans, rules] = await Promise.all([
    listDetails(),
    listDocuments(),
    listLetters(id),
    listAssets(),
    listMoves(),
    listLoans(),
    currentRules(),
  ]);
  const d = details.get(id);
  const mine = docs.filter((x) => x.employeeId === id);
  const missing = missingPapers(id, rules, docs);
  const held = moves.filter((m) => m.employeeId === id && !m.returned);
  const pay = hr.payroll.filter((r) => r.employeeId === id).slice(0, 12);
  const balance = hr.balanceOf(e);

  return (
    <>
      <SourceErrors errors={hr.errors} />
      {head}
      <div className="e-cols">
        <Card title="الشغل">
          <Facts
            rows={[
              ["التعاقد", contractLabel(e.contract)],
              ["من", e.start ? `${fullDate(e.start)} (${tenure(e.start, hr.today)})` : "—"],
              ["المرتب الأساسي", e.salary ? egp(e.salary) : "—"],
              ["رصيد الإجازات", balance === null ? "—" : `${balance} من ${e.allowance}`],
              ["الموبايل", <bdi key="p">{e.phone || "—"}</bdi>],
              ["الإيميل", <bdi key="e">{e.email || "—"}</bdi>],
            ]}
          />
          <p className="p-meta">بتتعدّل من سطره في صفحة الفريق.</p>
        </Card>
        <Card title="بيانات رسمية" note="للخطابات والتأمينات">
          <Act action={saveOfficial} hidden={{ employee: id }} buttons={[{ label: "احفظ" }]}>
            <div className="h-fields">
              <In label="الرقم القومي" name="nationalId" defaultValue={d?.nationalId} inputMode="numeric" maxLength={14} dir="ltr" autoComplete="off" />
              <In label="الرقم التأميني" name="insuranceNo" defaultValue={d?.insuranceNo} dir="ltr" autoComplete="off" />
              <Num label="الأجر التأميني" name="insuredWage" defaultValue={d?.insuredWage ?? ""} placeholder="فاضي = مش متأمّن عليه" />
              <In label="آخر يوم عمل" name="end" type="date" defaultValue={d?.end ?? ""} />
              <Pick
                label="تسجيل الحضور"
                name="clocks"
                defaultValue={d?.clocks ?? ""}
                options={[
                  ["", "حسب التعاقد (الدوام الكامل بس)"],
                  ["yes", "بيسجّل"],
                  ["no", "مش بيسجّل"],
                ]}
              />
            </div>
          </Act>
        </Card>
      </div>

      <Card title="المستندات" note={missing.length ? `ناقص: ${missing.join("، ")}` : "الأساسي كامل"}>
        <DocList
          docs={mine}
          today={hr.today}
          remove={(x) => (
            <Sure label="حذف">
              <Act action={deleteDocument} hidden={{ id: x.id }} className="h-answer" buttons={[{ label: "احذفه نهائي", outline: true }]} />
            </Sure>
          )}
        />
        <Fold title="+ ارفع مستند">
          <Act action={addStaffDocument} upload={staffUpload} hidden={{ employee: id }} buttons={[{ label: "ارفع" }]} reset>
            <div className="h-fields">
              <Pick label="النوع" name="kind" options={Object.entries(DOC_KIND)} empty="اختار…" defaultValue="" required />
              <FileIn label="الملف (PDF أو صورة، لحد 10 ميجا)" required />
              <In label="بينتهي يوم" name="expires" type="date" />
              <In label="وصف" name="name" dir="auto" placeholder="اختياري" />
            </div>
          </Act>
        </Fold>
      </Card>

      <div className="e-cols">
        <Card
          title="الخطابات"
          note={
            <Link href={`/admin/hr/letters?employee=${id}`} className="p-link">
              خطاب جديد ←
            </Link>
          }
        >
          {letters.length ? (
            <ul className="hx-lines">
              {letters.map((l) => (
                <li key={l.id}>
                  <Link href={`/admin/hr/letters/${l.id}`} className="p-link">
                    {l.title}
                    {l.voided ? " (ملغي)" : ""}
                  </Link>
                  <span className="p-meta">{fullDate(l.issuedOn)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>مفيش خطابات.</Empty>
          )}
        </Card>
        <Card title="معاه من الأصول">
          {held.length ? (
            <ul className="hx-lines">
              {held.map((m) => (
                <li key={m.id}>
                  <span>{assets.find((a) => a.id === m.assetId)?.name}</span>
                  <span className="p-meta">من {fullDate(m.given)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>مفيش.</Empty>
          )}
        </Card>
        <Card title="المرتبات والسلف">
          {pay.length || loans.some((l) => l.employeeId === id) ? (
            <ul className="hx-lines">
              {loans
                .filter((l) => l.employeeId === id)
                .map((l) => (
                  <li key={l.id}>
                    <span>سلفة {egp(l.amount)}</span>
                    <span className="p-meta">{l.status === "Closed" ? "مقفولة" : `فاضل ${egp(l.amount - loanPaid(l, hr.payroll))}`}</span>
                  </li>
                ))}
              {pay.map((r) => (
                <li key={r.id}>
                  <Link href={`/admin/hr/payroll/slip/${r.id}`} className="p-link">
                    {monthLabel(r.month)}
                  </Link>
                  <span className="num">{egp(r.net)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>لسه مفيش.</Empty>
          )}
        </Card>
      </div>
    </>
  );
}
