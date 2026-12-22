import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/seo";

/**
 * /robots.txt — allow the storefront, builder and catalog; keep private and
 * transactional surfaces out of search results. Served by Next at /robots.txt.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/admin/", "/api/", "/account/", "/cart", "/checkout", "/orders", "/login", "/register", "/seller/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
