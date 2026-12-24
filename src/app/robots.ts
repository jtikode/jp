import type { MetadataRoute } from "next";

const BASE_URL = "https://app.jpkop.in";

// Search engines may read the blog, the front door (home and shop sign-in) and
// the public guide pages, so Google can show a description for the app. Keep
// everything else blocked: the rest is behind a login, and the product pages
// are deliberately noindex (see /shop/p/[id]) so competitors can't scrape rates.
// "/$" means the home page only; /_next/ holds the files needed to draw a page.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/blog", "/$", "/shop/login", "/how-to-order", "/privacy-policy", "/_next/", "/icon.png", "/favicon.ico"], disallow: "/" },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
