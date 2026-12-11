import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Server Actions reject request bodies over 1MB by default; the billing
    // software's product master (~4,800 rows) and other list uploads exceed that.
    serverActions: { bodySizeLimit: "10mb" },
  },
  async headers() {
    return [
      {
        // Statically pre-built pages (e.g. /shop/login) are served with a long
        // s-maxage and no Vary on the RSC request headers, so a browser or CDN
        // can cache the raw RSC payload under the page's URL and later show it
        // as plain text. Vary keeps the HTML and RSC variants apart.
        source: "/:path*",
        headers: [{ key: "Vary", value: "RSC, Next-Router-State-Tree, Next-Router-Prefetch, Next-Router-Segment-Prefetch" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Browsers keep using https for a year after the first visit.
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
};

export default nextConfig;
