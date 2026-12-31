import Link from "next/link";
import { notFound } from "next/navigation";
import { PartnerView, type PartnerQuery } from "@/components/partners/PartnerView";
import { TryAgain } from "@/components/portal/Bits";
import { requireAdmin } from "@/lib/admin/auth";
import { buyerRates } from "@/lib/partners/rates";
import { getPartner, partnerBySlug } from "@/lib/partners/notion";

export const dynamic = "force-dynamic";
export const metadata = { title: "عرض كالشريك · لوحة المدير" };

/** The director sees a partner's portal exactly as the partner does, read-only. */
export default async function ViewAsPartner({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<PartnerQuery>;
}) {
  await requireAdmin();
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  const row = await partnerBySlug(slug).catch(() => undefined);
  if (row === undefined) return <TryAgain />;
  if (!row) notFound();
  const base = `/admin/partner-view/${row.slug}`;
  return (
    <PartnerView
      partner={await getPartner(row)}
      q={q}
      rates={buyerRates()}
      href={(p) => (Object.keys(p).length ? `${base}?${new URLSearchParams(p)}` : base)}
      banner={
        <div className="container">
          <p className="p-preview">
            إنت شايف البوابة زي ما <strong>{row.name}</strong> بيشوفوها (للقراءة بس).{" "}
            <Link href={`/admin/partner-portal/${row.slug}`} prefetch={false} className="p-link">
              رجوع لصفحة الشريك
            </Link>
          </p>
        </div>
      }
    />
  );
}
