import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PartnerView, type PartnerQuery } from "@/components/partners/PartnerView";
import { getPartner, isLocal, localPartners } from "@/lib/partners/local";
import { buyerRates } from "@/lib/partners/rates";
import { SAMPLE_DEALS } from "@/lib/partners/sample";
import { referClient, sendFeedback } from "./actions";

/**
 * The team's local preview of the partner portal. No sign-in, so it exists
 * only under `next dev`: a production build answers 404.
 */

export const metadata: Metadata = { title: "معاينة بوابة الشركاء · كامبين", robots: { index: false } };

export default async function PartnerPreview({
  params,
  searchParams,
}: {
  params: Promise<{ partner: string }>;
  searchParams: Promise<PartnerQuery & { sample?: string }>;
}) {
  if (!isLocal()) notFound();
  const [{ partner: slug }, q] = await Promise.all([params, searchParams]);
  const real = await getPartner(slug);
  if (!real) notFound();

  const sample = q.sample === "1";
  const base = `/preview/partner/${slug}`;
  const href = (p: Record<string, string>) => `${base}?${new URLSearchParams(sample ? { ...p, sample: "1" } : p)}`;
  const tab = q.tab ?? "overview";
  const others = (await localPartners()).filter((s) => s !== slug);

  return (
    <PartnerView
      partner={sample ? { ...real, deals: SAMPLE_DEALS } : real}
      q={q}
      rates={buyerRates()}
      href={href}
      feedback={(clientId) => sendFeedback.bind(null, slug, clientId)}
      refer={sample ? undefined : referClient.bind(null, slug)}
      banner={
        <div className="container">
          <p className="p-preview">
            {sample ? (
              <>
                <strong>اتفاقات وعمولات تجريبية، مش حقيقية.</strong>{" "}
                <Link href={`${base}?tab=${tab}`} className="p-link">
                  اخفي الأرقام التجريبية
                </Link>
              </>
            ) : (
              <>
                معاينة على جهازك، مش على الموقع.{" "}
                <Link href={`${base}?tab=${tab}&sample=1`} className="p-link">
                  شوف أرقام تجريبية
                </Link>
              </>
            )}
            {others.map((s) => (
              <span key={s}>
                {" · "}
                <Link href={`/preview/partner/${s}`} className="p-link">
                  افتح <bdi>{s}</bdi>
                </Link>
              </span>
            ))}
          </p>
        </div>
      }
    />
  );
}
