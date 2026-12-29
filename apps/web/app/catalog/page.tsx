import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight, PackageSearch, SlidersHorizontal, X } from "lucide-react";

import { BoardTraces } from "@/components/board-traces";
import {
  CatalogFilterPanel,
  CatalogMobileFilters,
  CatalogSortSelect,
  type CategoryOption,
} from "@/components/catalog/catalog-filters";
import { ProductCard } from "@/components/product-card";
import { buttonVariants } from "@/components/ui/button";
import { SectionLink } from "@/components/ui/section-header";
import { apiServerCached, type Category, type ProductsResult } from "@/lib/api";
import {
  catalogHref,
  countActiveFilters,
  parseCsv,
  toggleCsv,
  type CatalogFacets,
  type CatalogHrefOptions,
  type CatalogQuery,
} from "@/lib/catalog-filters";
import { NAV_GROUPS, buildNavGroups, categoryMeta } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { breadcrumbNode, graphJsonLd, jsonLdString, openGraphFor, twitterFor } from "@/lib/seo";
import { getNonce } from "@/lib/server/nonce";

type Search = Record<string, string | string[] | undefined>;

const SORT_VALUES = ["featured", "rating", "price-asc", "price-desc", "newest", "discount"];

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const params = await searchParams;
  const categoryParam = first(params.category).trim();
  const query = first(params.q).trim();
  let active: { slug: string; label: string } | null = null;
  if (categoryParam) {
    try {
      const { categories } = await apiServerCached<{ categories: Category[] }>("/api/v1/categories", { revalidate: 300 });
      const match = categories.find((c) => c.slug === categoryParam || c.id === categoryParam);
      if (match) active = { slug: match.slug, label: categoryMeta(match.slug, match.name).label };
    } catch {
      active = null;
    }
  }
  const baseTitle = active ? `${active.label} — Specs & Prices in Bangladesh` : "Catalog — PC Parts, Laptops & Gaming Gear";
  const title = query ? `${baseTitle}: “${query.slice(0, 36)}”` : baseTitle;
  const description = active
    ? `Shop ${active.label} at RigBd — compare specs, brands and prices with live filters. Cash on Delivery or card; delivery across Bangladesh (Dhaka ৳80, outside ৳130).`
    : "Browse 1,655 components, laptops, monitors and gaming gear at RigBd. Filter by department, brand, socket, memory type, capacity, refresh rate and more — Cash on Delivery available.";
  const path = active ? `/catalog?category=${active.slug}` : "/catalog";
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: openGraphFor({ title: `${title} — RigBd`, description, path }),
    twitter: twitterFor({ title: `${title} — RigBd`, description }),
  };
}

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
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

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Search> }) {
  const nonce = await getNonce();
  const params = await searchParams;
  const page = Math.max(1, Number(first(params.page) || "1") || 1);
  const sortRaw = first(params.sort);
  const sort = SORT_VALUES.includes(sortRaw) ? sortRaw : "featured";
  const dealActive = ["1", "true"].includes(first(params.deal)) || ["1", "true"].includes(first(params.onSale));

  // Recognised URL state, normalised for API calls and links.
  const clean: CatalogQuery = {};
  const q = first(params.q).trim();
  if (q) clean.q = q;
  const categoryParam = first(params.category).trim();
  if (categoryParam) clean.category = categoryParam;
  const brandList = parseCsv(first(params.brand));
  if (brandList.length) clean.brand = [...new Map(brandList.map((b) => [b.toLowerCase(), b])).values()].join(",");
  const minPrice = first(params.minPrice).trim();
  const maxPrice = first(params.maxPrice).trim();
  if (minPrice) clean.minPrice = minPrice;
  if (maxPrice) clean.maxPrice = maxPrice;
  const minRating = first(params.minRating).trim();
  if (minRating) clean.minRating = minRating;
  if (["1", "true"].includes(first(params.inStock))) clean.inStock = "1";
  if (dealActive) clean.deal = "1";
  if (sort !== "featured") clean.sort = sort;

  // Dynamic category-spec filters: spec.<key>=v1,v2
  for (const [key, value] of Object.entries(params)) {
    if (!/^spec\.[a-z0-9_]+$/i.test(key)) continue;
    const values = parseCsv(first(value));
    if (values.length) clean[key] = values.join(",");
  }

  const productQs = new URLSearchParams(clean);
  productQs.set("page", String(page));
  productQs.set("pageSize", "24");
  const facetQs = new URLSearchParams(clean);

  let result: ProductsResult = { items: [], total: 0, page, pageSize: 24 };
  let facets: CatalogFacets | null = null;
  let categories: Category[] = [];
  let apiFailed = false;
  try {
    const [r, cats, f] = await Promise.all([
      apiServerCached<ProductsResult>(`/api/v1/products?${productQs.toString()}`, { revalidate: 60 }),
      apiServerCached<{ categories: Category[] }>("/api/v1/categories", { revalidate: 300 }),
      apiServerCached<CatalogFacets>(`/api/v1/catalog/facets?${facetQs.toString()}`, { revalidate: 60 }),
    ]);
    result = r;
    categories = cats.categories;
    facets = f;
  } catch {
    apiFailed = true;
  }

  const activeCategory = categories.find((c) => c.slug === categoryParam || c.id === categoryParam);
  if (activeCategory) clean.category = activeCategory.slug;
  else delete clean.category;

  const meta = activeCategory ? categoryMeta(activeCategory.slug, activeCategory.name) : null;
  const { all } = buildNavGroups(categories.map((c) => ({ slug: c.slug, name: c.name })));
  const activeGroup = activeCategory ? NAV_GROUPS.find((group) => group.slugs.includes(activeCategory.slug)) : null;
  const siblings = activeGroup
    ? activeGroup.slugs
        .map((slug) => all.find((c) => c.slug === slug))
        .filter((c): c is (typeof all)[number] => Boolean(c))
    : [];

  const categoryOptions: CategoryOption[] = categories.map((c) => ({
    slug: c.slug,
    label: categoryMeta(c.slug, c.name).label,
  }));

  const heading = meta ? meta.label : "All products";
  const tagline = meta
    ? meta.tagline
    : "Components, laptops, monitors and gaming gear stocked and shipped by RigBd across Bangladesh.";
  const categoryCrumb = clean.category;
  const clearAllHref = categoryCrumb ? `/catalog?category=${encodeURIComponent(categoryCrumb)}` : "/catalog";
  const activeFilterCount = countActiveFilters(clean);

  // Active filter chips (each removes exactly one selection).
  const chips: Array<{ key: string; label: string; href: string }> = [];
  if (clean.q) chips.push({ key: "q", label: `Search: “${clean.q}”`, href: catalogHref(clean, { q: null }) });
  if (meta) {
    chips.push({
      key: "category",
      label: `Department: ${meta.label}`,
      href: catalogHref(clean, { category: null, brand: null }, { clearSpecs: true }),
    });
  }
  for (const brand of parseCsv(clean.brand)) {
    chips.push({ key: `brand-${brand}`, label: `Brand: ${brand}`, href: catalogHref(clean, { brand: toggleCsv(clean.brand, brand) }) });
  }
  for (const [key, value] of Object.entries(clean)) {
    if (!key.startsWith("spec.")) continue;
    const specKey = key.slice(5);
    const group = facets?.specs.find((g) => g.key === specKey);
    for (const token of parseCsv(value)) {
      const option = group?.options.find(
        (o) => o.value.toLowerCase() === token.toLowerCase() || o.label.toLowerCase() === token.toLowerCase(),
      );
      chips.push({
        key: `${key}-${token}`,
        label: `${group?.label ?? specKey}: ${option?.label ?? token}`,
        href: catalogHref(clean, { [key]: toggleCsv(value, token) }),
      });
    }
  }
  if (clean.minPrice || clean.maxPrice) {
    const min = clean.minPrice ? formatBDT(Number(clean.minPrice)) : "Any";
    const max = clean.maxPrice ? formatBDT(Number(clean.maxPrice)) : "Any";
    chips.push({ key: "price", label: `Price: ${min} – ${max}`, href: catalogHref(clean, { minPrice: null, maxPrice: null }) });
  }
  if (clean.minRating) {
    const rating = facets?.ratings.find((r) => r.value === clean.minRating);
    chips.push({
      key: "rating",
      label: `Rating: ${rating?.label ?? `${clean.minRating} & up`}`,
      href: catalogHref(clean, { minRating: null }),
    });
  }
  if (clean.inStock === "1") chips.push({ key: "instock", label: "In stock only", href: catalogHref(clean, { inStock: null }) });
  if (clean.deal === "1") chips.push({ key: "deal", label: "On offer", href: catalogHref(clean, { deal: null }) });

  // Quick filters in the masthead act as toggles.
  const quickFilters: Array<{ label: string; active: boolean; patch: Record<string, string | null> }> = [
    { label: "Top rated", active: sort === "rating", patch: { sort: sort === "rating" ? null : "rating" } },
    { label: "New in", active: sort === "newest", patch: { sort: sort === "newest" ? null : "newest" } },
    {
      label: "On offer",
      active: clean.deal === "1" && sort === "discount",
      patch: clean.deal === "1" && sort === "discount" ? { deal: null, sort: null } : { deal: "1", sort: "discount" },
    },
    { label: "In stock", active: clean.inStock === "1", patch: { inStock: clean.inStock === "1" ? null : "1" } },
    { label: "Budget first", active: sort === "price-asc", patch: { sort: sort === "price-asc" ? null : "price-asc" } },
  ];

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const currentPage = Math.min(page, totalPages);
  const hasPrev = currentPage > 1;
  const hasNext = currentPage < totalPages;
  const firstItem = result.total === 0 ? 0 : (currentPage - 1) * result.pageSize + 1;
  const lastItem = Math.min(result.total, currentPage * result.pageSize);
  const clearOpts: CatalogHrefOptions = {};

  return (
    <main>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: jsonLdString(
            graphJsonLd([
              breadcrumbNode([
                { name: "Home", path: "/" },
                { name: "Catalog", path: "/catalog" },
                ...(meta && clean.category ? [{ name: meta.label, path: `/catalog?category=${clean.category}` }] : []),
              ]),
            ]),
          ),
        }}
      />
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
            <p className="tabular font-mono text-sm font-medium text-muted-foreground">
              {result.total.toLocaleString("en-IN")} product{result.total === 1 ? "" : "s"}
            </p>
          </div>

          {/* Department rail + quick filters */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {siblings.length > 1 ? (
              <>
                {siblings.map((sibling) => {
                  const active = sibling.slug === activeCategory?.slug;
                  return (
                    <Link
                      key={sibling.slug}
                      href={catalogHref(clean, { category: sibling.slug, brand: null }, { clearSpecs: true })}
                      prefetch={false}
                      className={
                        active
                          ? "inline-flex h-8 items-center rounded-[var(--radius-control)] border border-board bg-board px-3 text-xs font-semibold text-board-fg"
                          : "inline-flex h-8 items-center rounded-[var(--radius-control)] border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:border-border-strong"
                      }
                    >
                      {sibling.label}
                    </Link>
                  );
                })}
                <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-border sm:block" />
              </>
            ) : null}
            {quickFilters.map((quick) => (
              <Link
                key={quick.label}
                href={catalogHref(clean, quick.patch)}
                prefetch={false}
                className={
                  quick.active
                    ? "inline-flex h-8 items-center rounded-[var(--radius-control)] border border-primary bg-primary-soft px-3 text-xs font-semibold text-primary-ink"
                    : "inline-flex h-8 items-center rounded-[var(--radius-control)] border border-transparent bg-surface-2 px-3 text-xs font-semibold text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
                }
              >
                {quick.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="container-page grid gap-6 py-7 lg:grid-cols-[292px_minmax(0,1fr)] lg:gap-8">
        {/* Desktop filter sidebar */}
        {facets ? (
          <aside className="hidden lg:block" aria-label="Product filters">
            <div
              className="scrollbar-thin sticky overflow-y-auto pb-6 pr-1"
              style={{ top: "calc(var(--site-header-h) + 16px)", maxHeight: "calc(100vh - var(--site-header-h) - 32px)" }}
            >
              <CatalogFilterPanel idPrefix="sidebar" facets={facets} query={clean} categories={categoryOptions} />
            </div>
          </aside>
        ) : (
          <div className="hidden lg:block" aria-hidden="true" />
        )}

        {/* Results column */}
        <div id="catalog-results" className="min-w-0 scroll-mt-[calc(var(--site-header-h)+24px)]">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <p className="text-sm text-muted-foreground">
              {apiFailed ? (
                "Catalog unavailable"
              ) : result.total === 0 ? (
                "No products found"
              ) : (
                <>
                  Showing{" "}
                  <span className="tabular font-mono font-semibold text-foreground">
                    {firstItem.toLocaleString("en-IN")}–{lastItem.toLocaleString("en-IN")}
                  </span>{" "}
                  of <span className="tabular font-mono font-semibold text-foreground">{result.total.toLocaleString("en-IN")}</span>
                </>
              )}
            </p>
            <div className="flex items-center gap-2">
              <CatalogSortSelect value={sort} query={clean} />
              {facets ? (
                <div className="lg:hidden">
                  <CatalogMobileFilters facets={facets} query={clean} categories={categoryOptions} />
                </div>
              ) : null}
            </div>
          </div>

          {/* Active filter chips */}
          {chips.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Active filters">
              {chips.map((chip) => (
                <Link
                  key={chip.key}
                  href={chip.href}
                  scroll={false}
                  aria-label={`Remove filter: ${chip.label}`}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] border border-primary/35 bg-primary-soft/70 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary"
                >
                  {chip.label}
                  <X className="size-3.5 text-primary-ink" aria-hidden="true" />
                </Link>
              ))}
              {chips.length > 1 ? (
                <Link
                  href={clearAllHref}
                  scroll={false}
                  className="ml-1 inline-flex items-center gap-1 text-xs font-semibold text-primary-ink underline underline-offset-4"
                >
                  Clear all{activeFilterCount > 1 ? ` (${activeFilterCount})` : ""}
                </Link>
              ) : null}
            </div>
          ) : null}

          {/* Hint when no department is chosen yet (desktop / mobile) */}
          {!clean.category && !apiFailed && result.total > 0 && facets ? (
            <div className="mt-4 flex items-start gap-2 rounded-[var(--radius)] border border-border bg-surface-2/60 px-3.5 py-2.5 text-xs text-muted-foreground">
              <SlidersHorizontal className="mt-0.5 size-3.5 shrink-0 text-primary-ink" aria-hidden="true" />
              <p>
                Choose a department (like RAM, Monitors or Graphics Cards) to unlock extra filters such as memory type, socket,
                capacity, refresh rate and department-only brands.
              </p>
            </div>
          ) : null}

          {/* Grid / states */}
          {apiFailed ? (
            <div className="mt-5 rounded-[var(--radius-panel)] border border-dashed border-border-strong bg-surface-1 p-10 text-center">
              <p className="font-display text-2xl">We couldn&apos;t load the catalog</p>
              <p className="mt-1.5 text-sm text-muted-foreground">The catalog service did not respond. Try again in a moment.</p>
              <Link href={catalogHref(clean, { page: null })} className={`${buttonVariants({ variant: "primary" })} mt-4`}>
                Try again
              </Link>
            </div>
          ) : result.items.length === 0 ? (
            <div className="mt-5 rounded-[var(--radius-panel)] border border-dashed border-border-strong bg-surface-1 p-10 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-full border-2 border-primary bg-background text-primary-ink">
                <PackageSearch className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 font-display text-2xl">No products match these filters</p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                {clean.q
                  ? `Nothing matched “${clean.q}”${meta ? ` in ${meta.label}` : ""} with the current filters.`
                  : "Try removing a filter or widening the price range."}
              </p>
              {chips.length > 0 ? (
                <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                  {chips.slice(0, 4).map((chip) => (
                    <Link
                      key={chip.key}
                      href={chip.href}
                      scroll={false}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:border-primary"
                    >
                      Remove {chip.label} <X className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Link href={clearAllHref} className={buttonVariants({ variant: "primary" })}>
                  Clear all filters
                </Link>
                {meta && clean.q ? (
                  <Link href={catalogHref({ q: clean.q })} className={buttonVariants({ variant: "outline" })}>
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
                  href={catalogHref(clean, { page: currentPage - 1 === 1 ? null : String(currentPage - 1) }, clearOpts)}
                  scroll={false}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Previous
                </Link>
              ) : (
                <span className={`${buttonVariants({ variant: "outline", size: "sm" })} pointer-events-none opacity-40`} aria-disabled="true">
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
                      href={catalogHref(clean, { page: item === 1 ? null : String(item) }, clearOpts)}
                      scroll={false}
                      aria-current={item === currentPage ? "page" : undefined}
                      className={
                        item === currentPage
                          ? "inline-flex size-9 items-center justify-center rounded-[var(--radius-control)] border border-foreground bg-foreground font-mono text-sm font-semibold text-background"
                          : "inline-flex size-9 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface-1 font-mono text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
                      }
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
                  href={catalogHref(clean, { page: String(currentPage + 1) }, clearOpts)}
                  scroll={false}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Next
                </Link>
              ) : (
                <span className={`${buttonVariants({ variant: "outline", size: "sm" })} pointer-events-none opacity-40`} aria-disabled="true">
                  Next
                </span>
              )}
            </nav>
          ) : null}

          {!apiFailed && result.items.length > 0 ? (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-sm">
              <p className="text-muted-foreground">Need a full compatible build?</p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <SectionLink href="/pc-builder">
                  Open the PC Builder <ArrowRight className="size-4" aria-hidden="true" />
                </SectionLink>
                <SectionLink href="/build-advisor">
                  Let the Build Advisor pick parts <ArrowRight className="size-4" aria-hidden="true" />
                </SectionLink>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
