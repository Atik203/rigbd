import type { MetadataRoute } from "next";

import { apiServerCached, type Category } from "@/lib/api";
import { SITE_URL } from "@/lib/seo";

/**
 * Re-generate hourly (ISR). With cached fetches and no cookies/dynamic APIs this
 * route is prerendered as ISR, so only an actual revalidation (at most once an
 * hour, when requested) calls the API — not every sitemap request.
 */
export const revalidate = 3600;

const STATIC_ENTRIES: Array<{ path: string; changeFrequency: "daily" | "weekly" | "monthly"; priority: number }> = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/catalog", changeFrequency: "daily", priority: 0.9 },
  { path: "/pc-builder", changeFrequency: "weekly", priority: 0.8 },
  { path: "/build-advisor", changeFrequency: "weekly", priority: 0.8 },
];

interface SitemapProductRow {
  slug: string;
  updated_at?: string | null;
}

/**
 * /sitemap.xml — static pages + all departments + every active product.
 * Products come from one lightweight index endpoint (GET /api/v1/products/sitemap)
 * instead of paging the catalog 17 times. Degrades gracefully to static/department
 * URLs if the API is unreachable during a build (e.g., CI without a running API).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = STATIC_ENTRIES.map((entry) => ({
    url: `${SITE_URL}${entry.path}`,
    lastModified: now,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));

  let categories: Category[] = [];
  try {
    categories = (await apiServerCached<{ categories: Category[] }>("/api/v1/categories", { revalidate: 3600 })).categories;
  } catch {
    categories = [];
  }
  for (const category of categories) {
    entries.push({
      url: `${SITE_URL}/catalog?category=${encodeURIComponent(category.slug)}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
    });
  }

  let products: SitemapProductRow[] = [];
  try {
    const data = await apiServerCached<{ products: SitemapProductRow[] }>("/api/v1/products/sitemap", { revalidate: 3600 });
    products = data.products ?? [];
  } catch {
    products = [];
  }

  const seen = new Set<string>();
  for (const product of products) {
    if (!product.slug || seen.has(product.slug)) continue;
    seen.add(product.slug);
    const modified = product.updated_at ?? null;
    const lastModified = modified && !Number.isNaN(Date.parse(modified)) ? new Date(modified) : now;
    entries.push({
      url: `${SITE_URL}/products/${product.slug}`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.6,
    });
  }

  return entries;
}
