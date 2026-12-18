import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CtaSection } from "@/components/CtaSection";
import { Accent, PageIntro } from "@/components/portfolio/PageIntro";
import { VerticalTabs } from "@/components/portfolio/VerticalTabs";
import { StoreFilter } from "@/components/portfolio/StoreFilter";
import { StoreCard } from "@/components/portfolio/StoreCard";
import {
  COMMERCE,
  STORES_ACTIVE,
  STORES_ACTIVE_SHARE,
  STORES_DELIVERED,
  countryLabel,
  countryTabs,
  sectorTabs,
  storesLabel,
} from "@/lib/portfolio";

const DESCRIPTION =
  "متاجر أطلقناها من الصفر أو نقلناها إلى شوبيفاي من منصات أخرى، لعلامات في مصر والخليج. المتاجر التي تحمل علامة Active تعمل الآن، افتحها وجرّبها بنفسك.";

export const metadata: Metadata = {
  title: "كامبين كومرس · أعمالنا · كامبين",
  description: DESCRIPTION,
  alternates: { canonical: "/portfolio/commerce" },
  openGraph: { title: "كامبين كومرس · أعمالنا", description: DESCRIPTION, url: "/portfolio/commerce" },
};

export default function CommercePage() {
  return (
    <div className="page">
      <Header ctaHref="/contact" />

      <main id="top">
        <div className="hero-zone" data-tone="mint">
          <div className="container">
            <PageIntro
              pill="كامبين كومرس"
              title={
                <>
                  متاجر شوبيفاي <Accent>تبيع فعلاً</Accent>.
                </>
              }
              text={DESCRIPTION}
            >
              <p className="store-count">
                <span>
                  <bdi dir="ltr">+{STORES_DELIVERED}</bdi> متجر على شوبيفاي
                </span>
                <span className="store-count-active">
                  <i aria-hidden="true" />
                  <span>
                    منها {STORES_ACTIVE} متجرًا نشطًا الآن (<bdi dir="ltr">{STORES_ACTIVE_SHARE}%</bdi>)
                  </span>
                </span>
              </p>
            </PageIntro>
          </div>
        </div>

        <div className="container">
          <VerticalTabs current="commerce" />

          <StoreFilter
            facets={[
              { key: "sector", label: "حسب الصناعة", all: "كل الصناعات", tabs: sectorTabs() },
              { key: "country", label: "حسب الدولة", all: "كل الدول", tabs: countryTabs() },
            ]}
            total={storesLabel(COMMERCE.length)}
            items={COMMERCE.map((s) => ({
              id: s.id,
              values: { sector: s.sector, country: countryLabel(s.country) },
              node: <StoreCard store={s} />,
            }))}
          />

          <CtaSection />
        </div>
      </main>

      <Footer />
    </div>
  );
}
