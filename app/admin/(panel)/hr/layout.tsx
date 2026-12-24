import { PageHead } from "@/components/portal/Bits";
import { Flash } from "@/components/hr/Flash";
import { HrTabs } from "@/components/admin/HrTabs";
import { ImportForm } from "@/components/admin/HrForms";
import { hrStage } from "@/lib/hr/data";

export const metadata = { title: "الموارد البشرية · لوحة المدير" };

/** KMPN's own team: people, leaves and payroll, kept in Supabase (0003_hr.sql). */
export default async function HrLayout({ children }: { children: React.ReactNode }) {
  const stage = await hrStage();
  return (
    <>
      <PageHead title="الموارد البشرية" lead="فريق كامبين: الناس، الحضور، الإجازات، المرتبات والخطابات." />
      {stage === "setup" ? (
        <div className="p-banner">
          <strong>جداول الـ HR لسه متعملتش.</strong> شغّل <code dir="ltr">supabase/migrations/0003_hr.sql</code> مرة واحدة في
          Supabase SQL Editor، وحدّث الصفحة. بياناتك في نوشن زي ما هي.
        </div>
      ) : (
        <>
          <HrTabs />
          {stage === "empty" ? (
            <div className="p-banner h-form">
              <span>
                <strong>الجداول جاهزة وفاضية.</strong> انقل الفريق والإجازات والمرتبات من نوشن قبل ما تضيف حد بإيدك. النقل مرة
                واحدة، ونوشن مش هيتغيّر.
              </span>
              <ImportForm />
            </div>
          ) : null}
          {children}
          <Flash />
        </>
      )}
    </>
  );
}
