import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { PartnerForm } from "@/components/partners/PartnerForm";
import { PARTNER_LIST, PROGRAM_STEPS, PROGRAM_TRACKS, SHOPIFY_SERVICES, type Partner } from "@/lib/partners";
import { PARTNER_FAQ, PARTNER_GAINS, PARTNER_STORIES, type PartnerStory } from "@/lib/partner-stories";

export const metadata: Metadata = {
  title: "برنامج الشركاء · كامبين",
  description:
    "قصص نجاح لكامبين مع شركائها، وطريقة الانضمام إلى برنامج الشركاء. كامبين شريك معتمد وموثّق لدى Shopify بتصنيف Select، ونعمل مع شركاء حلول متخصصين لخدمة التجّار.",
  alternates: { canonical: "/partners" },
};

/** Logos drawn inside a padded white square; the rest fill their tile. */
const CONTAINED = new Set(["shopify", "salla", "arba7"]);

function Logo({ p, size, radius }: { p: Partner; size: number; radius: number }) {
  const contained = CONTAINED.has(p.slug);
  return (
    <span
      role="img"
      aria-label={p.name}
      className="p-logo"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundImage: `url("${p.logo}")`,
        backgroundSize: contained ? "contain" : "cover",
        padding: contained ? Math.round(size * 0.16) : 0,
      }}
    />
  );
}

const TrackIcon = ({ kind }: { kind: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === "referral" ? (
      <path d="M17 7L7 17M8 7h9v9" />
    ) : (
      <>
        <rect x="3" y="3" width="11" height="11" rx="2" />
        <rect x="10" y="10" width="11" height="11" rx="2" />
      </>
    )}
  </svg>
);

/** One joint project: the picture, who did what, and where it stands. */
function Story({ s }: { s: PartnerStory }) {
  const partner = PARTNER_LIST.find((p) => p.slug === s.partner)!;
  const roles = [
    { who: "كامبين", items: s.ours },
    { who: partner.name, items: s.theirs },
  ];
  return (
    <article className="p-story" id={s.slug}>
      <div className="p-story-pic" style={{ background: s.image.bg }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={s.image.src} alt={s.image.alt} loading="lazy" style={s.image.fit ? { objectFit: s.image.fit } : undefined} />
      </div>
      <div className="p-story-body">
        <div className="p-story-who">
          <Logo p={partner} size={44} radius={12} />
          <span>
            <b dir="ltr" className="num">{partner.name}</b>
            <small>مع {s.client}</small>
          </span>
        </div>
        <h3>{s.title}</h3>
        <p>{s.summary}</p>
        <div className="p-story-roles">
          {roles.map((r) => (
            <div key={r.who}>
              <h4>{r.who}</h4>
              <ul>
                {r.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {s.facts.length > 0 && (
          <dl className="p-story-facts">
            {s.facts.map((f) => (
              <div key={f.label}>
                <dd dir="ltr" className="num">{f.value}</dd>
                <dt>{f.label}</dt>
              </div>
            ))}
          </dl>
        )}
        <div className="p-story-foot">
          <span>{s.status}</span>
          {s.href && <Link href={s.href}>القصة كاملة ←</Link>}
        </div>
      </div>
    </article>
  );
}

const H = ({ children }: { children: React.ReactNode }) => <h2 className="p-kick">{children}</h2>;

export default function PartnersPage() {
  const shopify = PARTNER_LIST.find((p) => p.slug === "shopify")!;

  return (
    <div className="page">
      <Header />

      <main id="top">
        <div className="container">
          {/* ------------------------------------------------------ hero ---- */}
          <section className="p-hero" style={{ padding: "clamp(28px, 5vw, 56px) 0 clamp(20px, 3vw, 32px)" }}>
            <div>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 14,
                  padding: "10px 18px 10px 10px",
                  borderRadius: 18,
                  background: "var(--hdr)",
                  boxShadow: "0 0 0 1px var(--line)",
                }}
              >
                <Logo p={shopify} size={46} radius={12} />
                <div dir="ltr" className="num" style={{ display: "grid", gap: 2, textAlign: "left" }}>
                  <b style={{ fontSize: 17 }}>KMPN Commerce</b>
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                    Shopify · <b style={{ color: "#5e8e3e" }}>Select Partner</b>
                  </span>
                </div>
              </div>
              <h1
                style={{
                  fontSize: "clamp(40px, 6vw, 70px)",
                  lineHeight: 1.25,
                  fontWeight: 700,
                  marginTop: 28,
                  textWrap: "balance",
                }}
              >
                شركاء نثق بهم،
                <br />
                وننمو معهم.
              </h1>
              <p style={{ fontSize: "clamp(16px, 1.6vw, 19px)", lineHeight: 1.85, color: "var(--fg2)", maxWidth: 620, marginTop: 16 }}>
                إن كانت شركتك تقدّم خدمة يحتاجها التجّار، فبإمكانك أن تكون شريكًا لنا: تُحيل إلينا
                عملاءك، أو تُكمل بخدمتك مشاريعنا معهم.
              </p>
              <div className="p-hero-cta">
              <a href="#apply" className="btn-primary" style={{ height: 56, padding: "0 30px", gap: 10, fontSize: 16.5 }}>
                قدّم طلب الانضمام
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M19 12H5M11 6l-6 6 6 6" />
                </svg>
              </a>
              {PARTNER_STORIES.length > 0 && (
                <a href="#stories" className="btn-outline" style={{ height: 56, padding: "0 26px", fontSize: 16.5 }}>
                  اطّلع على قصص النجاح
                </a>
              )}
              </div>
            </div>
            {/* Three columns of partner logos drifting up and down; each list is drawn
                twice so the loop has no seam (the copy is hidden from screen readers). */}
            <div className="p-marquee" aria-label="شركاؤنا">
              {[0, 1, 2].map((c) => {
                const col = PARTNER_LIST.filter((_, i) => i % 3 === c);
                return (
                  <div key={c} className="p-marquee-col">
                    <div className={c === 1 ? "p-marquee-track down" : "p-marquee-track"} style={{ animationDuration: `${[34, 40, 30][c]}s` }}>
                      {[0, 1].map((copy) => (
                        <div key={copy} className="p-marquee-set" aria-hidden={copy === 1 || undefined}>
                          {col.map((p) => (
                            <div key={p.slug} className="p-marquee-cell">
                              <Logo p={p} size={68} radius={18} />
                              <span dir="ltr" className="num">{p.name}</span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* --------------------------------------------------- stories ---- */}
          {PARTNER_STORIES.length > 0 && (
            <section id="stories" style={{ paddingTop: "clamp(44px, 6vw, 84px)", scrollMarginTop: 90 }}>
              <div className="p-head">
                <h2>قصص نجاح مع شركائنا</h2>
                <p>مشاريع عملنا عليها معًا، ودور كل طرف فيها.</p>
              </div>
              <div className="p-stories">
                {PARTNER_STORIES.map((s) => (
                  <Story key={s.slug} s={s} />
                ))}
              </div>
            </section>
          )}

          {/* -------------------------------------------------- partners ---- */}
          <section style={{ paddingTop: "clamp(44px, 5vw, 64px)" }}>
            <H>شركاؤنا الحاليون</H>
            <ul className="p-list">
              {PARTNER_LIST.map((p) => (
                <li key={p.slug}>
                  <Logo p={p} size={52} radius={13} />
                  <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                    <b dir="ltr" className="num" style={{ fontSize: 15, textAlign: "right" }}>
                      {p.name}
                    </b>
                    <small style={{ color: "var(--muted)", fontSize: 13.5 }}>{p.vertical}</small>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* ------------------------------------------------------ join ---- */}
          <section style={{ paddingTop: "clamp(56px, 7vw, 96px)" }}>
            <div className="p-head">
              <h2>طريقتان للعمل معنا</h2>
              <p>اختر ما يناسب شركتك. ويمكن أن تجمع بين الاثنتين.</p>
            </div>
          </section>
          {/* ---------------------------------------------------- tracks ---- */}
          <section className="p-tracks" style={{ paddingTop: 0 }}>
            {PROGRAM_TRACKS.map((t) => (
              <div key={t.value} className={`p-track ${t.value}`}>
                <span
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: "var(--hdr)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <TrackIcon kind={t.value} />
                </span>
                <h3 style={{ fontSize: "clamp(22px, 2.4vw, 26px)", fontWeight: 700 }}>{t.label}</h3>
                <p style={{ color: "var(--fg2)", fontSize: 16.5, lineHeight: 1.85 }}>{t.text}</p>
              </div>
            ))}
          </section>

          {/* ----------------------------------------------------- gains ---- */}
          <section style={{ paddingTop: "clamp(44px, 5vw, 64px)" }}>
            <H>ماذا تكسب من الشراكة؟</H>
            <ul className="p-gains">
              {PARTNER_GAINS.map((g) => (
                <li key={g.title}>
                  <h3>{g.title}</h3>
                  <p>{g.text}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* --------------------------------------------------- Shopify ---- */}
          <section style={{ paddingTop: "clamp(44px, 5vw, 64px)" }}>
            <H>تخصصاتنا في Shopify</H>
            <ul className="p-tags">
              {SHOPIFY_SERVICES.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>

          {/* ----------------------------------------------------- steps ---- */}
          <section style={{ paddingTop: "clamp(44px, 5vw, 64px)" }}>
            <H>الخطوات</H>
            <ol className="p-steps">
              {PROGRAM_STEPS.map((s, i) => (
                <li key={s.title}>
                  <span className="n num">{i + 1}</span>
                  <h3 style={{ fontSize: 22, fontWeight: 700 }}>{s.title}</h3>
                  <p style={{ color: "var(--fg2)", lineHeight: 1.8 }}>{s.text}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* ------------------------------------------------------- faq ---- */}
          <section style={{ paddingTop: "clamp(44px, 5vw, 64px)" }}>
            <H>أسئلة الشركاء</H>
            <div className="p-faq">
              {PARTNER_FAQ.map((f) => (
                <details key={f.q}>
                  <summary>
                    {f.q}
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </section>

          {/* ------------------------------------------------------ form ---- */}
          <section id="apply" style={{ padding: "clamp(56px, 7vw, 80px) 0 clamp(56px, 7vw, 90px)", scrollMarginTop: 90 }}>
            <PartnerForm />
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
