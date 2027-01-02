/**
 * Google Tag Manager: container GTM-WD8J5PQS ("www.kmpn.agency" in the KMPN
 * Agency GTM account). app/layout.tsx puts it on every page, the client
 * portal and the auth pages included. The director's pages (/admin) are
 * internal and do not load it.
 *
 * The App Router changes pages without a reload, so page views after the
 * first one reach GTM as browser-history changes: GA4's enhanced measurement
 * counts them, or use a History Change trigger.
 */
export const GTM_ID = "GTM-WD8J5PQS";

/** Google's snippet, plus the /admin check. Goes in <head>. */
const snippet = `(function(w,d,s,l,i){if(/^\\/admin(\\/|$)/.test(location.pathname))return;w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`;

export function GtmScript() {
  return <script dangerouslySetInnerHTML={{ __html: snippet }} />;
}

/** For visitors without JavaScript. Goes first in <body>. */
export function GtmNoScript() {
  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
        height="0"
        width="0"
        style={{ display: "none", visibility: "hidden" }}
      />
    </noscript>
  );
}
