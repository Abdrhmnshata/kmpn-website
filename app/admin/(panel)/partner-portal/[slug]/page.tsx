import Link from "next/link";
import { notFound } from "next/navigation";
import { Status, TryAgain } from "@/components/portal/Bits";
import { BuyerDeal, PartnerDeal, PartnerEmails, PartnerOpening, PartnerStage } from "@/components/admin/PartnerForms";
import { requireAdmin } from "@/lib/admin/auth";
import { FIT_LABEL, PAYMENT_LABEL, PAYMENT_TONE, SECTION_LABEL, STAGE_LABEL, STAGE_TONE } from "@/lib/partners/labels";
import { getPartner, partnerBySlug } from "@/lib/partners/notion";
import { buyerRates } from "@/lib/partners/rates";
import { commission } from "@/lib/partners/types";
import { formatMoney } from "@/lib/portal/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "الشريك · لوحة المدير" };

/** One partner: who opens its portal, what it sees, its clients' stages and the commissions both ways. */
export default async function AdminPartner({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  const row = await partnerBySlug(slug).catch(() => undefined);
  if (row === undefined) return <TryAgain />;
  if (!row) notFound();
  const partner = await getPartner(row);
  const buyer = row.kind === "buyer";
  const rates = buyerRates();
  // Those with an answer to act on come first.
  const clients = [...partner.clients].sort((a, b) => Number(Boolean(b.feedback)) - Number(Boolean(a.feedback)));

  return (
    <>
      <Link href="/admin/partner-portal" prefetch={false} className="p-link a-back">
        → كل الشركاء
      </Link>
      <header className="p-head a-detail-head">
        <h1>{row.name}</h1>
        <Link href={`/admin/partner-view/${row.slug}`} prefetch={false} className="p-link a-view">
          شوف بوابته ←
        </Link>
      </header>
      {partner.unread?.length ? (
        <p role="alert" className="p-notice p-notice-err">
          ماقدرناش نقرا: {partner.unread.map((s) => SECTION_LABEL[s]).join("، ")}. لو دي أول مرة، افتح صفحة الشريك في نوشن ← ••• ←
          Connections ← ضيف KMPN Portal.
        </p>
      ) : null}

      <section className="card p-card a-client">
        <div className="a-block">
          <strong className="a-block-title">الإيميلات اللي تدخل البوابة</strong>
          <PartnerEmails slug={row.slug} emails={row.emails} />
        </div>
        <div className="a-block">
          <strong className="a-block-title">اللي يشوفه</strong>
          <PartnerOpening slug={row.slug} active={row.active} sections={row.sections} choose={!buyer} />
        </div>
      </section>

      <section className="card p-card a-client">
        <strong className="a-block-title">{buyer ? "الفرص والعمولات" : "الترشيحات والعمولات"}</strong>
        {partner.deals.map((d) => (
          <details key={d.id} className="a-fold">
            <summary>
              <strong>{d.client}</strong>
              <span className="p-meta">{buyer ? d.terms?.package : `من ${d.from === "kmpn" ? "كامبين" : row.name}`}</span>
              <Status label={STAGE_LABEL[d.stage]} tone={STAGE_TONE[d.stage]} />
              <Status label={PAYMENT_LABEL[d.payment]} tone={PAYMENT_TONE[d.payment]} />
              <bdi dir="ltr">{formatMoney(commission(d), d.currency)}</bdi>
            </summary>
            {buyer ? (
              <BuyerDeal key={JSON.stringify(d)} slug={row.slug} deal={d} rates={rates} />
            ) : (
              <PartnerDeal slug={row.slug} partner={row.name} deal={d} />
            )}
          </details>
        ))}
        <details className="a-fold">
          <summary>
            <strong className="p-link">{buyer ? "+ فرصة جديدة" : "+ ترشيح جديد"}</strong>
          </summary>
          {buyer ? (
            <BuyerDeal key={partner.deals.length} slug={row.slug} rates={rates} />
          ) : (
            <PartnerDeal slug={row.slug} partner={row.name} clients={partner.clients.map((c) => c.name)} />
          )}
        </details>
      </section>

      {clients.length ? (
        <section className="card p-card a-client">
          <strong className="a-block-title">العملاء المقترحون</strong>
          {clients.map((c) => (
            <details key={c.id} className="a-fold">
              <summary>
                <strong>{c.name}</strong>
                <Status label={STAGE_LABEL[c.stage]} tone={STAGE_TONE[c.stage]} />
                {c.feedback?.fit ? <span className="p-meta">مناسب؟ {FIT_LABEL[c.feedback.fit]}</span> : null}
              </summary>
              {c.feedback ? (
                <div className="a-msg">
                  {c.feedback.text ? <p>{c.feedback.text}</p> : null}
                  {c.feedback.services ? <p>الخدمات: {c.feedback.services}</p> : null}
                  {c.feedback.times ? <p>المواعيد: {c.feedback.times}</p> : null}
                </div>
              ) : null}
              <PartnerStage slug={row.slug} clientId={c.id} stage={c.stage} />
            </details>
          ))}
        </section>
      ) : null}
    </>
  );
}
