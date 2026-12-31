import Link from "next/link";
import { Empty, PageHead, Status } from "@/components/portal/Bits";
import { requireAdmin } from "@/lib/admin/auth";
import { listPartners } from "@/lib/partners/notion";
import { SourceErrors } from "@/components/admin/AdminBits";
import { SECTION_LABEL } from "@/lib/partners/labels";

export const dynamic = "force-dynamic";
export const metadata = { title: "بوابات الشركاء · لوحة المدير" };

export default async function AdminPartnerPortals() {
  await requireAdmin();
  const partners = await listPartners().catch(() => null);
  return (
    <>
      <PageHead title="بوابات الشركاء" lead="الشريك الجديد بيتضاف كصف في جدول Partners في نوشن، والميديا باير بيتضاف لوحده لما توافق عليه من «المسجّلين»." />
      <SourceErrors errors={partners ? [] : ["الشركاء"]} />
      {partners?.length ? (
        <div className="p-list">
          {partners.map((p) => (
            <article key={p.id} className="card p-card a-ticket">
              <div className="a-client-head">
                <h2>
                  <Link href={`/admin/partner-portal/${p.slug}`} prefetch={false}>
                    {p.name}
                  </Link>
                </h2>
                {p.kind === "buyer" ? <Status label="ميديا باير" tone="info" /> : null}
                {!p.active ? (
                  <Status label="مقفولة" tone="off" />
                ) : p.emails.length ? (
                  <Status label="مفتوحة" tone="ok" />
                ) : (
                  <Status label="محتاجة إيميل" tone="warn" />
                )}
              </div>
              <span className="p-meta">{p.kind === "buyer" ? "الفرص · العمولات · الدليل" : p.sections.map((s) => SECTION_LABEL[s]).join(" · ")}</span>
              <div className="a-inline">
                <Link href={`/admin/partner-portal/${p.slug}`} prefetch={false} className="p-link">
                  عدّل
                </Link>
                <Link href={`/admin/partner-view/${p.slug}`} prefetch={false} className="p-link">
                  شوف بوابته ←
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : partners ? (
        <Empty>مفيش شركاء لسه.</Empty>
      ) : null}
    </>
  );
}
