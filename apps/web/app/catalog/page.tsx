import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight, PackageSearch, SlidersHorizontal, X } from "lucide-react";

import { BoardTraces } from "@/components/board-traces";
import { AutoSubmitSelect } from "@/components/catalog/auto-submit-select";
import { ProductCard } from "@/components/product-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { SectionLink } from "@/components/ui/section-header";
import {
  apiServer,
  type BrandCount,
  type Category,
  type ProductsResult,
} from "@/lib/api";
import { NAV_GROUPS, buildNavGroups, categoryMeta } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Catalog",
  description: "Browse components, laptops, monitors and gaming gear at RigBd.",
};

interface Search {
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: string;
  maxPrice?: string;
  minRating?: string;
  inStock?: string;
  deal?: string;
  onSale?: string;
  sort?: string;
  page?: string;
}

const SORT_OPTIONS = [
  { value: "featured", label: "Featured" },
  { value: "rating", label: "Top rated" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "newest", label: "Newest" },
  { value: "discount", label: "Biggest discount" },
];

function buildHref(clean: Record<string, string>, overrides: Record<string, string | null> = {}): string {
  const next: Record<string, string> = { ...clean };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === null || value === "") delete next[key];
    else next[key] = value;
  }
  const qs = new URLSearchParams(next).toString();
  return qs ? `/catalog?${qs}` : "/catalog";
}

function pageItems(page: number, total: number): Array<number | "gap"> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set<number>([1, total, page, page - 1, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  let previous = 0;
  for (const p of sorted) {
    if (previous && p - previous > 1) out.push("gap");
    out.push(p);
    previous = p;
  }
  return out;
}

function FilterFields({
  idPrefix,
  clean,
  categories,
  brands,
  dealActive,
}: {
  idPrefix: string;
  clean: Record<string, string>;
  categories: Category[];
  brands: BrandCount[];
  dealActive: boolean;
}) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <div className="flex flex-col gap-4">
      {dealActive ? <input type="hidden" name="deal" value="1" /> : null}
      <div>
        <label htmlFor={id("q")} className="text-xs font-semibold text-muted-foreground">
          Search
        </label>
        <input
          id={id("q")}
          name="q"
          type="search"
          defaultValue={clean.q ?? ""}
          placeholder="Product or brand…"
          autoComplete="off"
          className="field mt-1.5"
        />
      </div>
      <div>
        <label htmlFor={id("category")} className="text-xs font-semibold text-muted-foreground">
          Department
        </label>
        <select id={id("category")} name="category" defaultValue={clean.category ?? ""} className="field mt-1.5">
          <option value="">All departments</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {categoryMeta(c.slug, c.name).label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={id("brand")} className="text-xs font-semibold text-muted-foreground">
          Brand
        </label>
        <select id={id("brand")} name="brand" defaultValue={clean.brand ?? ""} className="field mt-1.5">
          <option value="">All brands</option>
          {brands.map((b) => (
            <option key={b.brand} value={b.brand}>
              {b.brand} ({b.products_count})
            </option>
          ))}
        </select>
      </div>
      <fieldset>
        <legend className="text-xs font-semibold text-muted-foreground">Price (৳)</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          <label className="sr-only" htmlFor={id("minPrice")}>
            Minimum price in taka
          </label>
          <input
            id={id("minPrice")}
            name="minPrice"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={clean.minPrice ?? ""}
            placeholder="Min"
            className="field"
          />
          <label className="sr-only" htmlFor={id("maxPrice")}>
            Maximum price in taka
          </label>
          <input
            id={id("maxPrice")}
            name="maxPrice"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={clean.maxPrice ?? ""}
            placeholder="Max"
            className="field"
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[
            { label: "Under ৳5k", max: "5000" },
            { label: "৳5k–15k", max: "15000", min: "5000" },
            { label: "৳15k–30k", max: "30000", min: "15000" },
            { label: "৳30k+", min: "30000" },
          ].map((preset) => (
            <Link
              key={preset.label}
              href={buildHref(clean, { minPrice: preset.min ?? null, maxPrice: preset.max ?? null, page: null })}
              className={cn(
                "rounded-[var(--radius-chip)] border px-2 py-1 text-[11px] font-medium transition-colors",
                clean.minPrice === preset.min && clean.maxPrice === preset.max
                  ? "border-primary bg-primary-soft text-primary-ink"
                  : "border-border text-muted-foreground hover:border-border-strong hover:text-foreground",
              )}
            >
              {preset.label}
            </Link>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={id("minRating")} className="text-xs font-semibold text-muted-foreground">
            Rating
          </label>
          <select id={id("minRating")} name="minRating" defaultValue={clean.minRating ?? ""} className="field mt-1.5">
            <option value="">Any</option>
            <option value="4.5">4.5 &amp; up</option>
            <option value="4">4.0 &amp; up</option>
            <option value="3.5">3.5 &amp; up</option>
          </select>
        </div>
        <div className="flex items-end pb-1">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              name="inStock"
              value="1"
              defaultChecked={clean.inStock === "1"}
              className="size-4 accent-[var(--primary)]"
            />
            In stock only
          </label>
        </div>
      </div>
    </div>
  );
}

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1") || 1);
  const dealActive = params.deal === "1" || params.onSale === "1" || params.deal === "true" || params.onSale === "true";
  const sort = SORT_OPTIONS.some((s) => s.value === params.sort) ? (params.sort as string) : "featured";

  // Recognised URL state (normalised for links/forms).
  const clean: Record<string, string> = {};
  if (params.q) clean.q = params.q;
  if (params.category) clean.category = params.category;
  if (params.brand) clean.brand = params.brand;
  if (params.minPrice) clean.minPrice = params.minPrice;
  if (params.maxPrice) clean.maxPrice = params.maxPrice;
  if (params.minRating) clean.minRating = params.minRating;
  if (params.inStock === "1") clean.inStock = "1";
  if (dealActive) clean.deal = "1";
  if (sort !== "featured") clean.sort = sort;

  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(clean)) qs.set(key, value);
  qs.set("page", String(page));
  qs.set("pageSize", "24");

  let result: ProductsResult = { items: [], total: 0, page, pageSize: 24 };
  let categories: Category[] = [];
  let brands: BrandCount[] = [];
  let apiFailed = false;
  try {
    const [r, cats, br] = await Promise.all([
      apiServer<ProductsResult>(`/api/v1/products?${qs.toString()}`),
      apiServer<{ categories: Category[] }>("/api/v1/categories"),
      apiServer<{ brands: BrandCount[] }>("/api/v1/brands"),
    ]);
    result = r;
    categories = cats.categories;
    brands = br.brands;
  } catch {
    apiFailed = true;
  }

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const currentPage = Math.min(page, totalPages);
  const { all } = buildNavGroups(categories.map((c) => ({ slug: c.slug, name: c.name })));
  const activeCategory = categories.find((c) => c.slug === clean.category);
  const meta = activeCategory ? categoryMeta(activeCategory.slug, activeCategory.name) : null;
  const activeGroup = activeCategory
    ? NAV_GROUPS.find((group) => group.slugs.includes(activeCategory.slug))
    : null;
  const siblings = activeGroup
    ? activeGroup.slugs
        .map((slug) => all.find((c) => c.slug === slug))
        .filter((c): c is (typeof all)[number] => Boolean(c))
    : [];

  const heading = meta ? meta.label : "All products";
  const tagline = meta
    ? meta.tagline
    : "Components, laptops, monitors and gaming gear stocked and shipped by RigBd across Bangladesh.";

  const filterSummary: string[] = [];
  if (clean.q) filterSummary.push(`“${clean.q}”`);
  if (meta) filterSummary.push(meta.label);
  if (clean.brand) filterSummary.push(clean.brand);
  if (dealActive) filterSummary.push("On offer");
  if (clean.inStock === "1") filterSummary.push("In stock");
  const activeFilterCount = filterSummary.length + (clean.minPrice || clean.maxPrice ? 1 : 0) + (clean.minRating ? 1 : 0);

  const chips: Array<{ label: string; remove: Record<string, string | null> }> = [];
  if (clean.q) chips.push({ label: `Search: “${clean.q}”`, remove: { q: null } });
  if (meta) chips.push({ label: `Department: ${meta.label}`, remove: { category: null, brand: null } });
  if (clean.brand) chips.push({ label: `Brand: ${clean.brand}`, remove: { brand: null } });
  if (clean.minPrice || clean.maxPrice) {
    const min = clean.minPrice ? `৳${Number(clean.minPrice).toLocaleString("en-IN")}` : "Any";
    const max = clean.maxPrice ? `৳${Number(clean.maxPrice).toLocaleString("en-IN")}` : "Any";
    chips.push({ label: `Price: ${min} – ${max}`, remove: { minPrice: null, maxPrice: null } });
  }
  if (clean.minRating) chips.push({ label: `Rating: ${clean.minRating}+`, remove: { minRating: null } });
  if (clean.inStock === "1") chips.push({ label: "In stock only", remove: { inStock: null } });
  if (dealActive) chips.push({ label: "On offer", remove: { deal: null, onSale: null } });

  const resetHref = clean.category ? `/catalog?category=${clean.category}` : "/catalog";
  const sortOptions = SORT_OPTIONS;
  const hasPrev = currentPage > 1;
  const hasNext = currentPage < totalPages;
  const firstItem = result.total === 0 ? 0 : (currentPage - 1) * result.pageSize + 1;
  const lastItem = Math.min(result.total, currentPage * result.pageSize);
  const keep = { ...clean };
  delete keep.sort;

  return (
    <main>
      {/* Department masthead */}
      <section className="relative overflow-hidden border-b border-border bg-surface-1">
        <BoardTraces className="pointer-events-none absolute -right-16 top-1/2 hidden h-[150%] w-[46%] -translate-y-1/2 text-trace opacity-50 lg:block" />
        <div className="container-page relative py-7 sm:py-9">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Link href="/" className="hover:text-foreground">
              Home
            </Link>
            <ChevronRight className="size-3.5" aria-hidden="true" />
            {meta ? (
              <>
                <Link href="/catalog" className="hover:text-foreground">
                  Catalog
                </Link>
                <ChevronRight className="size-3.5" aria-hidden="true" />
                <span className="text-foreground" aria-current="page">
                  {meta.label}
                </span>
              </>
            ) : (
              <span className="text-foreground" aria-current="page">
                Catalog
              </span>
            )}
          </nav>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <div className="max-w-2xl">
              <h1 className="font-display text-4xl leading-none tracking-tight sm:text-5xl">{heading}</h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">{tagline}</p>
            </div>
            <p className="font-mono text-sm font-medium text-muted-foreground tabular">
              {result.total.toLocaleString("en-IN")} product{result.total === 1 ? "" : "s"}
            </p>
          </div>

          {/* Department rail + quick filters */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {siblings.length > 1 ? (
              <>
                {siblings.map((sibling) => {
                  const active = sibling.slug === clean.category;
                  return (
                    <Link
                      key={sibling.slug}
                      href={buildHref(keep, { category: sibling.slug, brand: null, page: null })}
                      prefetch={false}
                      className={cn(
                        "inline-flex h-8 items-center rounded-[var(--radius-control)] border px-3 text-xs font-semibold transition-colors",
                        active
                          ? "border-board bg-board text-board-fg"
                          : "border-border bg-background text-foreground hover:border-border-strong",
                      )}
                    >
                      {sibling.label}
                    </Link>
                  );
                })}
                <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-border sm:block" />
              </>
            ) : null}
            {[
              { label: "Top rated", overrides: { sort: "rating" as string | null, page: null } },
              { label: "New in", overrides: { sort: "newest" as string | null, page: null } },
              { label: "On offer", overrides: { deal: "1" as string | null, sort: "discount" as string | null, page: null } },
              { label: "In stock", overrides: { inStock: "1" as string | null, page: null } },
              { label: "Budget first", overrides: { sort: "price-asc" as string | null, page: null } },
            ].map((quick) => {
              const active =
                (quick.label === "Top rated" && clean.sort === "rating") ||
                (quick.label === "New in" && clean.sort === "newest") ||
                (quick.label === "On offer" && dealActive) ||
                (quick.label === "In stock" && clean.inStock === "1" && !dealActive) ||
                (quick.label === "Budget first" && clean.sort === "price-asc");
              const merged: Record<string, string> = { ...clean };
              for (const [k, v] of Object.entries(quick.overrides)) {
                if (v === null) delete merged[k];
                else merged[k] = v;
              }
              if (quick.label === "On offer") delete merged.deal;
              const href = buildHref(merged, quick.label === "On offer" ? { deal: "1" } : {});
              return (
                <Link
                  key={quick.label}
                  href={href}
                  prefetch={false}
                  className={cn(
                    "inline-flex h-8 items-center rounded-[var(--radius-control)] border px-3 text-xs font-semibold transition-colors",
                    active
                      ? "border-primary bg-primary-soft text-primary-ink"
                      : "border-transparent bg-surface-2 text-muted-foreground hover:border-border-strong hover:text-foreground",
                  )}
                >
                  {quick.label}
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <div className="container-page grid gap-7 py-7 lg:grid-cols-[258px_minmax(0,1fr)] lg:gap-8">
        {/* Desktop filter sidebar */}
        <aside className="hidden lg:block">
          <div className="sticky overflow-y-auto pb-4 scrollbar-thin" style={{ top: "calc(var(--site-header-h) + 16px)", maxHeight: "calc(100vh - var(--site-header-h) - 32px)" }}>
            <form id="catalog-filters-d" action="/catalog" method="get" className="rounded-[var(--radius-card)] border border-border bg-surface-1 p-4" aria-label="Filter products">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <SlidersHorizontal className="size-4 text-primary-ink" aria-hidden="true" />
                  Filters
                </p>
                {activeFilterCount > 0 ? (
                  <Link href="/catalog" className="text-xs font-medium text-primary-ink underline underline-offset-2">
                    Clear all
                  </Link>
                ) : null}
              </div>
              <div className="mt-4">
                <FilterFields idPrefix="d" clean={clean} categories={categories} brands={brands} dealActive={dealActive} />
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <Button type="submit" className="w-full">
                  Apply filters
                </Button>
                <Link href={resetHref} prefetch={false} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "w-full")}>
                  Reset{meta ? ` ${meta.label.toLowerCase()}` : ""}
                </Link>
              </div>
            </form>
          </div>
        </aside>

        {/* Results column */}
        <div id="catalog-results" className="min-w-0 scroll-mt-[calc(var(--site-header-h)+24px)]">
          {/* Mobile filters */}
          <details className="group mb-4 rounded-[var(--radius-card)] border border-border bg-surface-1 lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="size-4 text-primary-ink" aria-hidden="true" />
                Filters
                {activeFilterCount > 0 ? (
                  <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none text-primary-foreground">
                    {activeFilterCount}
                  </span>
                ) : null}
              </span>
              <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
            </summary>
            <form id="catalog-filters-m" action="/catalog" method="get" className="border-t border-border p-4" aria-label="Filter products on mobile">
              <FilterFields idPrefix="m" clean={clean} categories={categories} brands={brands} dealActive={dealActive} />
              <div className="mt-4 flex gap-2">
                <Button type="submit" className="flex-1">
                  Apply filters
                </Button>
                <Link href={resetHref} prefetch={false} className={buttonVariants({ variant: "outline" })}>
                  Reset
                </Link>
              </div>
            </form>
          </details>

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {apiFailed ? (
                "Catalog unavailable"
              ) : result.total === 0 ? (
                "No products found"
              ) : (
                <>
                  Showing <span className="font-mono font-semibold text-foreground tabular">{firstItem.toLocaleString("en-IN")}–{lastItem.toLocaleString("en-IN")}</span> of{" "}
                  <span className="font-mono font-semibold text-foreground tabular">{result.total.toLocaleString("en-IN")}</span>
                  {filterSummary.length > 0 ? <span> · {filterSummary.join(" · ")}</span> : null}
                </>
              )}
            </p>
            <div className="hidden lg:block">
              <AutoSubmitSelect
                formId="catalog-filters-d"
                name="sort"
                defaultValue={sort}
                options={sortOptions}
                ariaLabel="Sort by"
                className="field w-48"
              />
            </div>
            <div className="lg:hidden">
              <AutoSubmitSelect
                formId="catalog-filters-m"
                name="sort"
                defaultValue={sort}
                options={sortOptions}
                ariaLabel="Sort by"
                className="field w-44"
              />
            </div>
          </div>

          {/* Active chips */}
          {chips.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {chips.map((chip) => (
                <Link
                  key={chip.label}
                  href={buildHref(clean, { ...chip.remove, page: null })}
                  aria-label={`Remove filter: ${chip.label}`}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] border border-border bg-surface-1 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-border-strong"
                >
                  {chip.label}
                  <X className="size-3.5 text-muted-foreground" aria-hidden="true" />
                </Link>
              ))}
              {chips.length > 1 ? (
                <Link href="/catalog" className="ml-1 text-xs font-semibold text-primary-ink underline underline-offset-4">
                  Clear all
                </Link>
              ) : null}
            </div>
          ) : null}

          {/* Grid / states */}
          {apiFailed ? (
            <div className="mt-6 rounded-[var(--radius-panel)] border border-dashed border-border-strong bg-surface-1 p-10 text-center">
              <p className="font-display text-2xl">We couldn&apos;t load the catalog</p>
              <p className="mt-1.5 text-sm text-muted-foreground">The catalog service did not respond. Try again in a moment.</p>
              <Link href={buildHref(clean, { page: null })} className={cn(buttonVariants({ variant: "primary" }), "mt-4")}>
                Try again
              </Link>
            </div>
          ) : result.items.length === 0 ? (
            <div className="mt-6 rounded-[var(--radius-panel)] border border-dashed border-border-strong bg-surface-1 p-10 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-full border-2 border-primary bg-background text-primary-ink">
                <PackageSearch className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 font-display text-2xl">No products match these filters</p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                {clean.q ? `Nothing matched “${clean.q}”${meta ? ` in ${meta.label}` : ""} with the current filters.` : "Try removing a filter or widening the price range."}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Link href="/catalog" className={buttonVariants({ variant: "primary" })}>
                  Clear all filters
                </Link>
                {meta && clean.q ? (
                  <Link href={buildHref(clean, { category: null, page: null })} className={buttonVariants({ variant: "outline" })}>
                    Search all departments
                  </Link>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
              {result.items.map((product, index) => (
                <ProductCard key={product.id} product={product} priority={index < 4} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {!apiFailed && result.items.length > 0 && totalPages > 1 ? (
            <nav aria-label="Pagination" className="mt-8 flex items-center justify-between gap-3">
              {hasPrev ? (
                <Link
                  href={buildHref(clean, { page: currentPage - 1 === 1 ? null : String(currentPage - 1) })}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Previous
                </Link>
              ) : (
                <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")} aria-disabled="true">
                  Previous
                </span>
              )}
              <div className="hidden items-center gap-1 sm:flex">
                {pageItems(currentPage, totalPages).map((item, i) =>
                  item === "gap" ? (
                    <span key={`gap-${i}`} className="px-1.5 text-sm text-muted-foreground">
                      …
                    </span>
                  ) : (
                    <Link
                      key={item}
                      href={buildHref(clean, { page: item === 1 ? null : String(item) })}
                      aria-current={item === currentPage ? "page" : undefined}
                      className={cn(
                        "inline-flex size-9 items-center justify-center rounded-[var(--radius-control)] border font-mono text-sm font-semibold transition-colors",
                        item === currentPage
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-surface-1 text-foreground hover:border-border-strong",
                      )}
                    >
                      {item}
                    </Link>
                  ),
                )}
              </div>
              <span className="font-mono text-sm text-muted-foreground sm:hidden">
                Page {currentPage} / {totalPages}
              </span>
              {hasNext ? (
                <Link
                  href={buildHref(clean, { page: String(currentPage + 1) })}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Next
                </Link>
              ) : (
                <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-40")} aria-disabled="true">
                  Next
                </span>
              )}
            </nav>
          ) : null}

          {!apiFailed && result.items.length > 0 ? (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-sm">
              <p className="text-muted-foreground">Looking for something specific?</p>
              <SectionLink href="/build-advisor">
                Let the Build Advisor pick compatible parts <ArrowRight className="size-4" aria-hidden="true" />
              </SectionLink>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
