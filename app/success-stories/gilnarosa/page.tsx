import type { Metadata } from "next";
import fs from "node:fs";
import path from "node:path";
import { preload } from "react-dom";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import "./gilnarosa.css";

const TITLE = "جيلناروزا · قصة نجاح · كامبين";
const DESCRIPTION =
  "متجر يشرح قبل أن يبيع: إعادة تصميم متجر جيلناروزا وكتابة محتوى 72 صفحة منتج، وتوحيد تصميم كل قسم، ونظام بيانات على Shopify.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/success-stories/gilnarosa",
    images: [{ url: "/assets/gilnarosa/og.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/assets/gilnarosa/og.png"],
  },
};

export const dynamic = "force-static";

/* The page body is plain HTML in body.html, styled by gilnarosa.css (every
   rule scoped under .gr-case). Both are generated from the case-study source
   by D:\Claude\GR\case-study\to-site.js; small text fixes can go straight
   into body.html. The case study keeps the KMPN document type (Montserrat
   for Latin and digits, Cairo for Arabic), served from
   public/assets/gilnarosa/fonts/ and declared at the top of gilnarosa.css. */
const BODY = fs.readFileSync(
  path.join(process.cwd(), "app/success-stories/gilnarosa/body.html"),
  "utf8",
);

const FONTS = ["cairo-arabic", "montserrat-latin"];

export default function GilnarosaCaseStudy() {
  for (const f of FONTS) {
    preload(`/assets/gilnarosa/fonts/${f}.woff2`, {
      as: "font",
      type: "font/woff2",
      crossOrigin: "anonymous",
    });
  }

  return (
    <div className="page">
      <Header ctaHref="/contact" />

      <main id="top">
        <div className="gr-case" dangerouslySetInnerHTML={{ __html: BODY }} />
      </main>

      <Footer />
    </div>
  );
}
