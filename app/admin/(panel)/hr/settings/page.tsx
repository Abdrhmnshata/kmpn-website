import { OfficeFields } from "@/components/admin/OfficeFields";
import { Act } from "@/components/hr/Act";
import { Card, In, L, NeedsMore, Num, Pick } from "@/components/hr/Fields";
import { saveSettings } from "@/app/admin/hr-more-actions";
import { requireAdmin } from "@/lib/admin/auth";
import { ALERT_METRIC, DOC_KIND, fullDate } from "@/lib/hr/labels";
import { currentRules, listRules, moreReady } from "@/lib/hr/more";
import { ALERT_METRICS, type Tier } from "@/lib/hr/rules";
import { INSURANCE } from "@/lib/hr/tax";
import { thisMonth, today } from "@/lib/hr/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "الإعدادات · الموارد البشرية" };

function Tiers({ name, tiers, label }: { name: string; tiers: Tier[]; label: string }) {
  const n = Math.min(5, Math.max(4, tiers.length + 1));
  return (
    <fieldset className="e-types">
      <legend>{label}</legend>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="hx-tier">
          <Num label="من دقيقة" name={`${name}From${i}`} defaultValue={tiers[i]?.from ?? ""} />
          <Num label="خصم (يوم)" name={`${name}Days${i}`} defaultValue={tiers[i]?.days ?? ""} />
        </div>
      ))}
    </fieldset>
  );
}

/** The company's details and the rules attendance and pay follow. A past month keeps the rules it had. */
export default async function HrSettingsPage() {
  await requireAdmin();
  if (!(await moreReady())) return <NeedsMore />;
  const [r, versions] = await Promise.all([currentRules(), listRules()]);
  const law = INSURANCE.find((i) => i.from <= thisMonth())!;
  const last = versions.at(-1);
  return (
    <Act action={saveSettings} buttons={[{ label: "احفظ الإعدادات" }]} className="h-form hx-settings">
      <Card title="بيانات الشركة" note="بتظهر على الخطابات ومفردات المرتب">
        <div className="h-fields">
          <In label="الاسم الرسمي بالعربي" name="companyAr" defaultValue={r.company.ar} dir="rtl" />
          <In label="الاسم الرسمي بالإنجليزي" name="companyEn" defaultValue={r.company.en} dir="ltr" />
          <In label="اللي بيمضي (اسم وصفة)" name="signatory" defaultValue={r.company.signatory} dir="rtl" />
          <In label="اللي بيمضي بالإنجليزي" name="signatoryEn" defaultValue={r.company.signatoryEn} dir="ltr" />
          <In label="العنوان" name="address" defaultValue={r.company.address} wide dir="auto" />
        </div>
      </Card>

      <Card title="تسجيل الحضور" note="للدوام الكامل، إلا لو غيّرتها من ملف الموظف">
        <OfficeFields clock={r.clock} />
        <div className="h-fields">
          <In label="بداية اليوم" name="start" type="time" defaultValue={r.start} required />
          <In label="نهاية اليوم" name="end" type="time" defaultValue={r.end} required />
          <Num label="ساعات الأذونات في الشهر" name="permission" defaultValue={r.permission / 60} />
        </div>
      </Card>

      <Card title="الجزاءات والأوفرتايم" note="الجزاءات بتستنى قرارك دايمًا">
        <Tiers name="late" label="التأخير" tiers={r.late} />
        <Tiers name="early" label="الانصراف بدري (سيبه فاضي لو مفيش خصم)" tiers={r.early} />
        <div className="h-fields">
          <Num label="يوم الغياب بكام يوم" name="absent" defaultValue={r.absent} />
          <Num label="انصراف مش متسجّل (يوم)" name="missingOut" defaultValue={r.missingOut} />
          <Num label="أقصى خصم في الشهر (يوم)" name="cap" defaultValue={r.cap} />
          <Num label="ساعة الأوفرتايم ×" name="overtime" defaultValue={r.overtime} />
          <Num label="أوفرتايم يوم الإجازة ×" name="overtimeOff" defaultValue={r.overtimeOff} />
        </div>
        <p className="p-meta">
          قانون العمل 14 لسنة 2025 بيحط سقف 5 أيام لخصم الجزاءات في الشهر. راجع الأرقام دي مع المحامي قبل ما تشتغل بيها.
        </p>
      </Card>

      <Card title="الضرايب والتأمينات">
        <div className="h-fields">
          <Pick
            label="مين بيحسبها"
            name="tax"
            defaultValue={r.tax}
            options={[
              ["manual", "المحاسب بيكتبها بإيده"],
              ["auto", "السيستم يحسبها والمحاسب يراجع"],
            ]}
          />
          <Num label="نسبة الموظف في التأمينات %" name="insRate" defaultValue={r.insurance.rate ?? ""} placeholder={`${law.rate}`} />
          <Num label="أقل أجر تأميني" name="insMin" defaultValue={r.insurance.min ?? ""} placeholder={`${law.min}`} />
          <Num label="أقصى أجر تأميني" name="insMax" defaultValue={r.insurance.max ?? ""} placeholder={`${law.max}`} />
        </div>
        <p className="p-meta">
          الفاضي بيمشي على أرقام السنة المكتوبة في السيستم. خلّي المحاسب يراجع أول شهر على حساباته قبل ما تعتمد على الحساب التلقائي.
        </p>
      </Card>

      <Card title="المتابعة">
        <fieldset className="a-checks">
          <legend className="p-meta">مستندات لازم تبقى في ملف كل واحد</legend>
          {Object.entries(DOC_KIND)
            .filter(([k]) => k !== "receipt" && k !== "other")
            .map(([k, label]) => (
              <label key={k} className="a-check">
                <input type="checkbox" name="papers" value={k} defaultChecked={r.papers.includes(k)} />
                <span>{label}</span>
              </label>
            ))}
        </fieldset>
        <p className="p-meta">نبّهني في «نظرة عامة» لما يوصل (سيبه فاضي لو مش عايزه):</p>
        <div className="h-fields">
          {ALERT_METRICS.map((m) => (
            <Num key={m} label={ALERT_METRIC[m]} name={`alert-${m}`} defaultValue={r.alerts.find((a) => a.metric === m)?.value ?? ""} />
          ))}
        </div>
      </Card>

      <div className="h-fields">
        <L label="تتطبّق من يوم">
          <input name="from" type="date" className="field" defaultValue={today()} required />
        </L>
      </div>
      <p className="p-meta">
        الأيام اللي قبل التاريخ ده بتفضل على القواعد القديمة.{last ? ` آخر نسخة من ${fullDate(last.from)}.` : ""}
      </p>
    </Act>
  );
}
