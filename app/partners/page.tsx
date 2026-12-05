import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CtaSection } from "@/components/CtaSection";
import { PartnerLogo } from "@/components/partners/PartnerLogo";
import { PARTNER_GROUPS, PARTNER_LIST, PROGRAM_STEPS, PROGRAM_TRACKS, type Partner } from "@/lib/partners";

export const metadata: Metadata = {
  title: "شركاؤنا · كامبين",
  description:
    "كامبين شريك موثّق ومعتمد من Shopify بتصنيف Select، ونعمل مع شركاء حلول متخصصين لنبني لعملائنا منظومة نمو متكاملة.",
  alternates: { canonical: "/partners" },
};

function PartnerCard({ p }: { p: Partner }) {
  return (
    <article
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
          <span style={{ fontSize: 13.5, color: "var(--muted)" }}>{p.vertical}</span>
        </div>
      </div>
      <p style={{ fontSize: 14.5, lineHeight: 1.85, color: "var(--fg2)" }}>{p.intro}</p>
      {p.caseStudy && (
        <p
          style={{
            fontSize: 14,
            lineHeight: 1.8,
            paddingTop: 12,
            borderTop: "1px solid var(--card-border)",
          }}
        >
          <strong style={{ color: "var(--accent)" }}>عملنا معًا: </strong>
          {p.caseStudy}
        </p>
      )}
    </article>
  );
}

export default function PartnersPage() {
  const shopify = PARTNER_LIST.find((p) => p.slug === "shopify")!;
  const platforms = PARTNER_LIST.filter((p) => p.group === "platform" && p.slug !== "shopify");
  const solutions = PARTNER_LIST.filter((p) => p.group === "solution");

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
          {/* ------------------------------------ Shopify, featured ---- */}
          <section style={{ padding: "clamp(28px, 4vw, 48px) 0 0" }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
                gap: "20px clamp(24px, 4vw, 48px)",
                padding: "clamp(22px, 3.5vw, 36px)",
                border: "1px solid var(--card-border)",
                borderRadius: 24,
                background: "var(--bg)",
                alignItems: "center",
              }}
            >
              <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <PartnerLogo partner={shopify} size={72} />
                  <div style={{ display: "grid", gap: 6 }}>
                    <strong className="num" style={{ fontSize: "clamp(24px, 3vw, 32px)" }}>
                      {shopify.name}
                    </strong>
                    <span className="pill" dir="ltr" style={{ justifySelf: "start" }}>
                      <span className="dot" />
                      {shopify.tier}
                    </span>
                  </div>
                </div>
                <p style={{ lineHeight: 1.9, color: "var(--fg2)" }}>{shopify.intro}</p>
              </div>
              <ul
                style={{
                  margin: 0,
                  padding: 0,
                  listStyle: "none",
                  display: "grid",
                  gap: 10,
                  color: "var(--fg2)",
                  fontSize: 14.5,
                }}
              >
                {shopify.offers.map((o) => (
                  <li key={o} style={{ display: "flex", gap: 10, lineHeight: 1.75 }}>
                    <span
                      aria-hidden="true"
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: "50%",
                        background: "var(--accent)",
                        flex: "none",
                        marginTop: 10,
                      }}
                    />
                    {o}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* ------------------------------------------- the rest ---- */}
          {[
            { g: PARTNER_GROUPS[0], items: platforms },
            { g: PARTNER_GROUPS[1], items: solutions },
          ].map(({ g, items }) => (
            <section
              key={g.id}
              style={{
                padding: "clamp(28px, 4vw, 48px) 0 clamp(8px, 2vw, 20px)",
                display: "grid",
                gap: 20,
              }}
            >
              <div style={{ display: "grid", gap: 6 }}>
                <h2 style={{ fontSize: "clamp(22px, 2.6vw, 30px)", fontWeight: 700 }}>
                  {g.title}
                </h2>
                <p style={{ color: "var(--fg2)", lineHeight: 1.8, maxWidth: 640 }}>{g.lead}</p>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))",
                  gap: 14,
                }}
              >
                {items.map((p) => (
                  <PartnerCard key={p.slug} p={p} />
                ))}
              </div>
            </section>
          ))}

          {/* ------------------------------------ Partnership program ---- */}
          <section
            id="program"
            className="sec-line-t"
            style={{
              padding: "clamp(40px, 5vw, 64px) 0",
              display: "grid",
              gap: 24,
              scrollMarginTop: 80,
            }}
          >
            <div style={{ display: "grid", gap: 8, maxWidth: 680 }}>
              <span className="pill" style={{ justifySelf: "start" }}>
                <span className="dot" />
                برنامج الشراكة
              </span>
              <h2 style={{ fontSize: "clamp(24px, 3vw, 36px)", fontWeight: 700, lineHeight: 1.4 }}>
                انضم كشريك لكامبين
              </h2>
              <p style={{ color: "var(--fg2)", lineHeight: 1.9 }}>
                نفتح باب الشراكة لشركات الحلول والاستشاريين الذين يخدمون التجار، بصيغتين
                حسب طبيعة عملك.
              </p>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
                gap: 14,
              }}
            >
              {PROGRAM_TRACKS.map((t) => (
                <article
                  key={t.title}
                  style={{
                    display: "grid",
                    gap: 10,
                    padding: 22,
                    border: "1px solid var(--card-border)",
                    borderRadius: 20,
                    background: "var(--bg)",
                    alignContent: "start",
                  }}
                >
                  <h3 style={{ fontSize: 19, fontWeight: 700 }}>{t.title}</h3>
                  <p style={{ fontSize: 14.5, lineHeight: 1.85, color: "var(--fg2)" }}>{t.text}</p>
                </article>
              ))}
            </div>

            <ol
              style={{
                margin: 0,
                padding: 0,
                listStyle: "none",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: 12,
              }}
            >
              {PROGRAM_STEPS.map((s, i) => (
                <li key={s} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <span
                    className="num"
                    dir="ltr"
                    style={{ fontSize: 22, fontWeight: 800, color: "var(--accent)", lineHeight: 1.2 }}
                  >
                    {"0" + (i + 1)}
                  </span>
                  <span style={{ lineHeight: 1.8, color: "var(--fg2)" }}>{s}</span>
                </li>
              ))}
            </ol>

            <div>
              <Link href="/contact" className="btn-primary" style={{ display: "inline-flex" }}>
                قدّم طلب الشراكة
              </Link>
            </div>
          </section>

          <CtaSection />
        </div>
      </main>

      <Footer />
    </div>
  );
}
