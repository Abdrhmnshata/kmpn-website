import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CtaSection } from "@/components/CtaSection";
import { PartnerLogo } from "@/components/partners/PartnerLogo";
import { PARTNER_LIST, getPartner, otherPartners } from "@/lib/partners";

type Params = { params: Promise<{ slug: string }> };

/** Every partner is prerendered; anything else is a 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return PARTNER_LIST.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = getPartner((await params).slug);
  if (!p) return {};
  const title = `${p.name} · شركاء كامبين`;
  return {
    title,
    description: p.intro,
    alternates: { canonical: `/partners/${p.slug}` },
    openGraph: { title, description: p.intro, url: `/partners/${p.slug}` },
  };
}

export default async function PartnerPage({ params }: Params) {
  const p = getPartner((await params).slug);
  if (!p) notFound();
  const more = otherPartners(p.slug);

  return (
    <div className="page">
      <Header />

      <main id="top">
        <div className="hero-zone" data-tone="sky">
          <div className="container">
            <nav
              aria-label="مسار التصفح"
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                padding: "clamp(24px, 3vw, 36px) 0 0",
                fontSize: 14,
                color: "var(--muted)",
              }}
            >
              <Link href="/partners">الشركاء</Link>
              <span aria-hidden="true">←</span>
              <span dir="auto" style={{ color: "var(--fg2)" }}>
                {p.name}
              </span>
            </nav>

            <section
              style={{
                padding: "clamp(20px, 3vw, 32px) 0 clamp(32px, 4vw, 48px)",
                display: "grid",
                gap: 18,
                maxWidth: 760,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <PartnerLogo partner={p} size={72} />
                <div style={{ display: "grid", gap: 4 }}>
                  <h1
                    dir="auto"
                    className="num"
                    style={{ fontSize: "clamp(30px, 4.6vw, 52px)", lineHeight: 1.15, fontWeight: 800 }}
                  >
                    {p.name}
                  </h1>
                  <span style={{ color: "var(--fg2)", fontSize: 15 }}>{p.vertical}</span>
                </div>
              </div>
              {p.tier && (
                <span className="pill" style={{ justifySelf: "start" }} dir="ltr">
                  <span className="dot" />
                  {p.tier}
                </span>
              )}
              <p
                style={{
                  fontSize: 17,
                  lineHeight: 1.9,
                  color: "var(--fg2)",
                  textWrap: "pretty",
                }}
              >
                {p.intro}
              </p>
            </section>
          </div>
        </div>

        <div className="container">
          <section
            style={{
              padding: "clamp(28px, 4vw, 48px) 0",
              display: "grid",
              gap: 16,
            }}
          >
            <h2 style={{ fontSize: "clamp(22px, 2.6vw, 30px)", fontWeight: 700 }}>
              ماذا نقدم معًا
            </h2>
            <ul
              style={{
                margin: 0,
                padding: 0,
                listStyle: "none",
                display: "grid",
                gap: 10,
              }}
            >
              {p.offers.map((o) => (
                <li
                  key={o}
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "flex-start",
                    padding: "14px 18px",
                    border: "1px solid var(--card-border)",
                    borderRadius: 16,
                    background: "var(--bg)",
                    lineHeight: 1.8,
                    color: "var(--fg2)",
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: "var(--accent)",
                      flex: "none",
                      marginTop: 11,
                    }}
                  />
                  {o}
                </li>
              ))}
            </ul>
          </section>

          {p.caseStudy && (
            <section
              className="sec-line-t"
              style={{ padding: "clamp(28px, 4vw, 48px) 0", display: "grid", gap: 14 }}
            >
              <h2 style={{ fontSize: "clamp(22px, 2.6vw, 30px)", fontWeight: 700 }}>
                عملنا معًا
              </h2>
              <p
                style={{
                  padding: "20px 22px",
                  borderRadius: 20,
                  border: "1px solid var(--card-border)",
                  background: "var(--bg)",
                  fontSize: 16.5,
                  lineHeight: 1.9,
                }}
              >
                {p.caseStudy}
              </p>
            </section>
          )}

          {p.site && (
            <section style={{ paddingBottom: "clamp(24px, 3vw, 40px)" }}>
              <a
                href={p.site}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline"
              >
                موقع {p.name} الرسمي
              </a>
            </section>
          )}

          <section
            className="sec-line-t"
            style={{ padding: "clamp(28px, 4vw, 48px) 0", display: "grid", gap: 16 }}
          >
            <h2 style={{ fontSize: "clamp(20px, 2.2vw, 26px)", fontWeight: 700 }}>
              شركاء آخرون
            </h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))",
                gap: 12,
              }}
            >
              {more.map((o) => (
                <Link
                  key={o.slug}
                  href={`/partners/${o.slug}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: 14,
                    border: "1px solid var(--card-border)",
                    borderRadius: 16,
                    background: "var(--bg)",
                  }}
                >
                  <PartnerLogo partner={o} size={44} />
                  <span style={{ display: "grid", lineHeight: 1.4, minWidth: 0 }}>
                    <strong dir="auto" className="num" style={{ fontSize: 15 }}>
                      {o.name}
                    </strong>
                    <span style={{ fontSize: 13, color: "var(--muted)" }}>{o.vertical}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>

          <CtaSection />
        </div>
      </main>

      <Footer />
    </div>
  );
}
