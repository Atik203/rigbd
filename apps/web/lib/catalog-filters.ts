/** Shared types + URL-state helpers for the catalog filter experience (client & server safe). */

export type FacetKind = "terms" | "buckets" | "toggle";

export interface CatalogFacetOption {
  value: string;
  label: string;
  count: number;
  selected: boolean;
}

export interface CatalogFacetGroup {
  key: string;
  label: string;
  kind: FacetKind;
  options: CatalogFacetOption[];
}

export interface PriceBucketOption extends CatalogFacetOption {
  min: number | null;
  max: number | null;
}

export interface CatalogFacets {
  total: number;
  category: { slug: string; name: string } | null;
  brands: CatalogFacetOption[];
  specs: CatalogFacetGroup[];
  price: {
    min: number | null;
    max: number | null;
    buckets: PriceBucketOption[];
  };
  ratings: CatalogFacetOption[];
  availability: {
    inStock: { count: number; selected: boolean };
    onOffer: { count: number; selected: boolean };
  };
}

export type CatalogQuery = Record<string, string>;

/** Comma-separated multi-value query params (brands, spec values). */
export function parseCsv(value: string | null | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Toggle one value inside a comma-separated param. Returns null when nothing remains selected. */
export function toggleCsv(current: string | null | undefined, value: string): string | null {
  const list = parseCsv(current);
  const needle = value.toLowerCase();
  const exists = list.some((entry) => entry.toLowerCase() === needle);
  const next = exists ? list.filter((entry) => entry.toLowerCase() !== needle) : [...list, value];
  return next.length ? next.join(",") : null;
}

export function isCsvSelected(current: string | null | undefined, value: string): boolean {
  const needle = value.toLowerCase();
  return parseCsv(current).some((entry) => entry.toLowerCase() === needle);
}

export interface CatalogHrefOptions {
  /** Remove every `spec.*` filter (e.g. when changing department). */
  clearSpecs?: boolean;
  /** Keep the existing `page` param instead of resetting to page 1. */
  keepPage?: boolean;
}

/**
 * Build a `/catalog?...` href from the current clean query plus a patch
 * (`null`/`undefined`/`""` removes a key). Page resets to 1 by default.
 */
export function catalogHref(
  query: CatalogQuery,
  patch: Record<string, string | null | undefined> = {},
  opts: CatalogHrefOptions = {},
): string {
  const next: CatalogQuery = { ...query };
  if (opts.clearSpecs) {
    for (const key of Object.keys(next)) if (key.startsWith("spec.")) delete next[key];
  }
  if (!opts.keepPage && !("page" in patch)) delete next.page;
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === undefined || value === "") delete next[key];
    else next[key] = value;
  }
  const qs = new URLSearchParams(next).toString();
  return qs ? `/catalog?${qs}` : "/catalog";
}

/** Number of active filter selections (everything except category, sort and page). */
export function countActiveFilters(query: CatalogQuery): number {
  let count = 0;
  if (query.q) count += 1;
  count += parseCsv(query.brand).length;
  for (const [key, value] of Object.entries(query)) {
    if (key.startsWith("spec.")) count += parseCsv(value).length;
  }
  if (query.minPrice || query.maxPrice) count += 1;
  if (query.minRating) count += 1;
  if (query.inStock === "1") count += 1;
  if (query.deal === "1") count += 1;
  return count;
}

/** Highlight a price bucket only when min/max match its bounds exactly. */
export function priceBucketSelected(bucket: PriceBucketOption, query: CatalogQuery): boolean {
  const min = bucket.min === null ? "" : String(bucket.min);
  const max = bucket.max === null ? "" : String(bucket.max);
  return (query.minPrice ?? "") === min && (query.maxPrice ?? "") === max && (min !== "" || max !== "");
}

export function formatBdtShort(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "";
  return `৳${Math.round(value).toLocaleString("en-IN")}`;
}
