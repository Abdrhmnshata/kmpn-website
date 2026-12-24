import { signOut } from "@/app/auth-actions";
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
      <form action={signOut}>
        <button type="submit" className="btn-outline p-submit h-btn">
          تسجيل الخروج
        </button>
      </form>
    </>
  );
}
