import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CtaSection } from "@/components/CtaSection";
import { PartnerLogo } from "@/components/partners/PartnerLogo";
import { PARTNER_GROUPS, PARTNER_LIST } from "@/lib/partners";

export const metadata: Metadata = {
  title: "شركاؤنا · كامبين",
  description:
    "المنصات والشركات التي نعمل معها لنبني لعملائنا منظومة نمو متكاملة: Shopify وMeta وGoogle Ads وسلة وشركاء الحلول.",
  alternates: { canonical: "/partners" },
};

export default function PartnersPage() {
  return (
    <div className="page">
      <Header />

      <main id="top">
        <div className="hero-zone" data-tone="sky">
          <div className="container">
            <section
              style={{
                padding: "clamp(40px, 6vw, 80px) 0 clamp(32px, 4vw, 48px)",
                display: "grid",
                gap: 18,
                maxWidth: 760,
              }}
            >
              <span className="pill" style={{ justifySelf: "start" }}>
                <span className="dot" />
                الشركاء
              </span>
              <h1
                style={{
                  fontSize: "clamp(34px, 5.2vw, 60px)",
                  lineHeight: 1.3,
                  fontWeight: 700,
                  textWrap: "balance",
                }}
              >
                نكبر <span style={{ color: "var(--accent)" }}>مع شركائنا</span>، ويكبر
                عملاؤنا معنا.
              </h1>
              <p
                style={{
                  fontSize: 17,
                  lineHeight: 1.9,
                  color: "var(--fg2)",
                  textWrap: "pretty",
                }}
              >
                لا نبني كل شيء وحدنا. نختار شركاء نثق بهم، ونضم خبرتهم لمشاريعنا حين
                يحتاج العميل ما هو أبعد من المتجر والإعلان.
              </p>
            </section>
          </div>
        </div>

        <div className="container">
          {PARTNER_GROUPS.map((g) => {
            const items = PARTNER_LIST.filter((p) => p.group === g.id);
            return (
              <section
                key={g.id}
                style={{
                  padding: "clamp(28px, 4vw, 48px) 0 clamp(20px, 3vw, 36px)",
                  display: "grid",
                  gap: 20,
                }}
              >
                <div style={{ display: "grid", gap: 6 }}>
                  <h2 style={{ fontSize: "clamp(22px, 2.6vw, 30px)", fontWeight: 700 }}>
                    {g.title}
                  </h2>
                  <p style={{ color: "var(--fg2)", lineHeight: 1.8, maxWidth: 640 }}>
                    {g.lead}
                  </p>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))",
                    gap: 14,
                  }}
                >
                  {items.map((p) => (
                    <Link
                      key={p.slug}
                      href={`/partners/${p.slug}`}
                      style={{
                        display: "grid",
                        gap: 14,
                        padding: 20,
                        border: "1px solid var(--card-border)",
                        borderRadius: 20,
                        background: "var(--bg)",
                        alignContent: "start",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <PartnerLogo partner={p} />
                        <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                          <strong dir="auto" className="num" style={{ fontSize: 18 }}>
                            {p.name}
                          </strong>
                          {p.tier && (
                            <span dir="ltr" style={{ fontSize: 13, color: "var(--accent)", justifySelf: "start" }}>
                              {p.tier}
                            </span>
                          )}
                        </div>
                      </div>
                      <p style={{ fontSize: 14.5, lineHeight: 1.8, color: "var(--fg2)" }}>
                        {p.vertical}
                      </p>
                      <span style={{ fontSize: 14, fontWeight: 600, color: "var(--accent)" }}>
                        تفاصيل الشراكة ←
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}

          <CtaSection />
        </div>
      </main>

      <Footer />
    </div>
  );
}
