import type { ApiResult } from "@rigbd/shared";

const SERVER_API_BASE = process.env.API_INTERNAL_URL ?? "http://localhost:4000";

async function parseResult<T>(res: Response): Promise<T> {
  const body = (await res.json()) as ApiResult<T>;
  if (!body.ok) throw new Error(body.error.message);
  return body.data;
}

/** Server-side fetch (absolute API URL, no-store so demo data stays fresh). */
export async function apiServer<T>(path: string): Promise<T> {
  const res = await fetch(`${SERVER_API_BASE}${path}`, { cache: "no-store" });
  return parseResult<T>(res);
}

/** Browser fetch via the Next rewrite proxy (same-origin, cookies included). */
export async function apiClient<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  return parseResult<T>(res);
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  price: string;
  stock: number;
  image_urls: string[];
  rating_avg: string;
  rating_count: number;
  category_name: string;
  category_slug: string;
  seller_shop_name: string | null;
}

export interface ProductDetail extends ProductListItem {
  description: string | null;
  compare_at_price: string | null;
  specs: Record<string, unknown>;
  seller_slug: string | null;
  seller_location: string | null;
}

export interface Review {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  reviewer_name: string;
}

export interface ProductsResult {
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BrandCount {
  brand: string;
  products_count: number;
}
