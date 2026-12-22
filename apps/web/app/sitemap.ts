import type { MetadataRoute } from "next";

import { apiServer, type Category, type ProductListItem, type ProductsResult } from "@/lib/api";
import { SITE_URL } from "@/lib/seo";

/** Re-generate hourly (ISR) so new products, prices and categories stay fresh. */
export const revalidate = 3600;

const PAGE_SIZE = 100;

const STATIC_ENTRIES: Array<{ path: string; changeFrequency: "daily" | "weekly" | "monthly"; priority: number }> = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/catalog", changeFrequency: "daily", priority: 0.9 },
  { path: "/pc-builder", changeFrequency: "weekly", priority: 0.8 },
  { path: "/build-advisor", changeFrequency: "weekly", priority: 0.8 },
];

type ProductRow = ProductListItem & { updated_at?: string | null; created_at?: string | null };

/**
 * /sitemap.xml — static pages + all departments + every active product.
 * Degrades gracefully to static/department URLs if the API is unreachable
 * during a build (e.g., CI without a running API).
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
    categories = (await apiServer<{ categories: Category[] }>("/api/v1/categories")).categories;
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

  const products: ProductRow[] = [];
  try {
    const first = await apiServer<ProductsResult>(`/api/v1/products?page=1&pageSize=${PAGE_SIZE}&sort=newest`);
    products.push(...(first.items as ProductRow[]));
    const totalPages = Math.min(200, Math.ceil(first.total / PAGE_SIZE));
    for (let page = 2; page <= totalPages; page++) {
      try {
        const res = await apiServer<ProductsResult>(`/api/v1/products?page=${page}&pageSize=${PAGE_SIZE}&sort=newest`);
        products.push(...(res.items as ProductRow[]));
      } catch {
        break; // keep what we already collected
      }
    }
  } catch {
    products.length = 0;
  }

  const seen = new Set<string>();
  for (const product of products) {
    if (!product.slug || seen.has(product.slug)) continue;
    seen.add(product.slug);
    const modified = product.updated_at ?? product.created_at ?? null;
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
