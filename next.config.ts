import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * The browser keeps a portal or admin page it just showed for 30 seconds,
   * so going back to a tab is instant. Signing out, or any change made from
   * the dashboard or the portal, clears it at once.
   */
  experimental: {
    staleTimes: { dynamic: 30 },
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "assets.lightfunnels.com",
        pathname: "/**",
      },
    ],
  },

  /**
   * kmpn.agency is the canonical host (it is also the `metadataBase` in
   * app/layout.tsx). Without this, both hosts served the same pages and
   * search engines saw every page twice.
   */
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.kmpn.agency" }],
        destination: "https://kmpn.agency/:path*",
        permanent: true,
      },
    ];
  },

  /**
   * The company film is tens of megabytes: keep it in the browser instead of
   * asking again on every visit. Files there carry a version in their name.
   */
  async headers() {
    return [
      {
        source: "/assets/story/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
