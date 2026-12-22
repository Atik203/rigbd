"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Check, ChevronDown, LoaderCircle, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  catalogHref,
  countActiveFilters,
  priceBucketSelected,
  toggleCsv,
  type CatalogFacets,
  type CatalogHrefOptions,
  type CatalogQuery,
} from "@/lib/catalog-filters";
import { cn } from "@/lib/utils";

export interface CategoryOption {
  slug: string;
  label: string;
}

const sortOptions = [
  { value: "featured", label: "Featured" },
  { value: "rating", label: "Top rated" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "newest", label: "Newest" },
  { value: "discount", label: "Biggest discount" },
];

export function CatalogSortSelect({ value, query }: { value: string; query: CatalogQuery }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <label className="inline-flex items-center">
      <span className="sr-only">Sort by</span>
      <select
        aria-label="Sort by"
        value={value}
        disabled={isPending}
        onChange={(e) => {
          const next = e.target.value;
          startTransition(() => {
            router.push(catalogHref(query, { sort: next === "featured" ? null : next }), { scroll: false });
          });
        }}
        className="field h-10 w-44 text-sm sm:w-48"
      >
        {sortOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

interface FilterPanelProps {
  idPrefix: string;
  facets: CatalogFacets;
  query: CatalogQuery;
  categories: CategoryOption[];
  framed?: boolean;
  inDrawer?: boolean;
  onClose?: () => void;
}

/** Category-aware filter controls: department-aware brands, spec facets with counts, price, rating & availability. */
export function CatalogFilterPanel({ idPrefix, facets, query, categories, framed = true, inDrawer = false, onClose }: FilterPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [brandFilter, setBrandFilter] = useState("");
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const activeCount = countActiveFilters(query);
  const clearAllHref = query.category ? `/catalog?category=${encodeURIComponent(query.category)}` : "/catalog";
  const categoryName = facets.category?.name ?? null;

  function go(patch: Record<string, string | null | undefined>, opts?: CatalogHrefOptions) {
    const href = catalogHref(query, patch, opts);
    startTransition(() => {
      router.push(href, { scroll: false });
    });
  }

  const brands = facets.brands;
  const brandTerm = brandFilter.trim().toLowerCase();
  const filteredBrands = brandTerm ? brands.filter((b) => b.label.toLowerCase().includes(brandTerm)) : brands;
  const visibleBrands = showAllBrands || brandTerm ? filteredBrands : filteredBrands.slice(0, 8);
  const specGroups = facets.specs.filter((group) => group.options.length > 0);

  const brandSection = (
    <FilterSection
      title="Brand"
      hint={categoryName ? `Brands stocked in ${categoryName}` : "All stocked brands"}
      action={
        brands.length > 8 ? (
          <span className="font-mono text-[10px] font-semibold text-muted-foreground">{brands.length}</span>
        ) : null
      }
    >
      {brands.length > 8 ? (
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            placeholder="Search brands…"
            aria-label="Search brands"
            autoComplete="off"
            className="field h-9 text-xs"
            style={{ paddingLeft: "2rem" }}
          />
        </div>
      ) : null}
      {brands.length === 0 ? (
        <p className="text-xs text-muted-foreground">No brands match the current search.</p>
      ) : filteredBrands.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No brand matches “{brandFilter.trim()}”.{" "}
          <button type="button" onClick={() => setBrandFilter("")} className="font-semibold text-primary-ink underline underline-offset-2">
            Clear
          </button>
        </p>
      ) : (
        <fieldset>
          <legend className="sr-only">Brand</legend>
          <div className="flex flex-col">
            {visibleBrands.map((brand) => (
              <CheckRow
                key={brand.value}
                id={`${idPrefix}-brand-${slugId(brand.value)}`}
                checked={brand.selected}
                disabled={brand.count === 0 && !brand.selected}
                onChange={() => go({ brand: toggleCsv(query.brand, brand.value) })}
                label={brand.label}
                count={brand.count}
              />
            ))}
          </div>
          {!brandTerm && filteredBrands.length > 8 ? (
            <button
              type="button"
              onClick={() => setShowAllBrands((v) => !v)}
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary-ink hover:underline"
            >
              {showAllBrands ? "Show fewer brands" : `Show all ${filteredBrands.length} brands`}
              <ChevronDown className={cn("size-3.5 transition-transform", showAllBrands && "rotate-180")} aria-hidden="true" />
            </button>
          ) : null}
        </fieldset>
      )}
    </FilterSection>
  );

  return (
    <div
      aria-busy={isPending}
      className={cn(
        framed && "rounded-[var(--radius-card)] border border-border bg-surface-1 shadow-[0_18px_44px_-38px_rgb(0_0_0/0.45)]",
      )}
    >
      {/* Header */}
      <div
        className={cn(
          "flex items-center justify-between gap-2 px-4 pb-3 pt-4",
          inDrawer && "sticky top-0 z-10 border-b border-border bg-surface-1/95 backdrop-blur",
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <SlidersHorizontal className="size-4 shrink-0 text-primary-ink" aria-hidden="true" />
          <h2 id={inDrawer ? "mobile-filters-title" : undefined} className="whitespace-nowrap text-sm font-semibold">
            Filters
          </h2>
          {activeCount > 0 ? (
            <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-primary-foreground">
              {activeCount}
            </span>
          ) : null}
          {isPending ? <LoaderCircle className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" /> : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {activeCount > 0 ? (
            <Link
              href={clearAllHref}
              prefetch={false}
              scroll={false}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary-ink hover:underline"
            >
              <RotateCcw className="size-3" aria-hidden="true" /> Clear all
            </Link>
          ) : null}
          {onClose ? (
            <button
              type="button"
              autoFocus={inDrawer}
              onClick={onClose}
              aria-label="Close filters"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface-1 text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      <p className={cn("border-t border-border bg-surface-2/50 px-4 py-2.5 text-[11px] leading-relaxed text-muted-foreground", inDrawer && "border-t-0")}>
        {categoryName ? (
          <>
            Filtering <span className="font-semibold text-foreground">{categoryName}</span> — brands, specs and counts adapt to this
            department.
          </>
        ) : (
          <>Pick a department to unlock spec filters like socket, memory type, capacity and refresh rate.</>
        )}
      </p>

      <div className="border-t border-border px-4 py-4">
        <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground" htmlFor={`${idPrefix}-category`}>
          Department
          <select
            id={`${idPrefix}-category`}
            value={query.category ?? ""}
            onChange={(e) => go({ category: e.target.value || null, brand: null }, { clearSpecs: true })}
            className="field mt-1.5 text-sm font-normal normal-case tracking-normal"
          >
            <option value="">All departments</option>
            {categories.map((category) => (
              <option key={category.slug} value={category.slug}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Search within results */}
      <FilterSection title="Search">
        <form
          key={`q-${query.q ?? ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            const value = String(new FormData(e.currentTarget).get("q") ?? "").trim();
            go({ q: value || null });
          }}
          className="relative"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            name="q"
            defaultValue={query.q ?? ""}
            placeholder={categoryName ? `Search in ${categoryName}…` : "Product, brand or keyword…"}
            aria-label="Search products"
            autoComplete="off"
            className="field h-10 text-sm"
            style={{ paddingLeft: "2.25rem", paddingRight: query.q ? "2.25rem" : undefined }}
          />
          {query.q ? (
            <button
              type="button"
              onClick={() => go({ q: null })}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </form>
      </FilterSection>

      {brandSection}

      {/* Category-aware specification facets */}
      {specGroups.map((group) => {
        const selectedCount = group.options.filter((o) => o.selected).length;
        const expanded = expandedGroups[group.key] ?? false;
        const visible = expanded ? group.options : group.options.slice(0, 6);
        return (
          <fieldset key={group.key} className="border-t border-border px-4 py-4">
            <legend className="sr-only">{group.label}</legend>
            <div className="flex items-center justify-between gap-2">
              <span className="tag text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{group.label}</span>
              {selectedCount > 0 ? (
                <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-primary-ink">
                  {selectedCount}
                </span>
              ) : null}
            </div>
            <div className="mt-2 flex flex-col">
              {visible.map((option) => (
                <CheckRow
                  key={option.value}
                  id={`${idPrefix}-spec-${group.key}-${slugId(option.value)}`}
                  checked={option.selected}
                  disabled={option.count === 0 && !option.selected}
                  onChange={() =>
                    go({
                      [`spec.${group.key}`]: group.kind === "toggle" ? (option.selected ? null : "1") : toggleCsv(query[`spec.${group.key}`], option.value),
                    })
                  }
                  label={option.label}
                  count={option.count}
                />
              ))}
            </div>
            {group.options.length > 6 ? (
              <button
                type="button"
                onClick={() => setExpandedGroups((prev) => ({ ...prev, [group.key]: !expanded }))}
                className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary-ink hover:underline"
              >
                {expanded ? "Show fewer" : `Show all ${group.options.length}`}
                <ChevronDown className={cn("size-3.5 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
              </button>
            ) : null}
          </fieldset>
        );
      })}

      {/* Price */}
      <FilterSection title="Price (৳)">
        <div className="flex flex-col">
          {facets.price.buckets.map((bucket) => {
            const selected = priceBucketSelected(bucket, query);
            return (
              <CheckRow
                key={bucket.value}
                id={`${idPrefix}-price-${bucket.value}`}
                checked={selected}
                disabled={bucket.count === 0 && !selected}
                onChange={() =>
                  selected
                    ? go({ minPrice: null, maxPrice: null })
                    : go({
                        minPrice: bucket.min === null ? null : String(bucket.min),
                        maxPrice: bucket.max === null ? null : String(bucket.max),
                      })
                }
                label={bucket.label}
                count={bucket.count}
              />
            );
          })}
        </div>
        <form
          key={`price-${query.minPrice ?? ""}-${query.maxPrice ?? ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            let min = Number(String(form.get("minPrice") ?? "").trim());
            let max = Number(String(form.get("maxPrice") ?? "").trim());
            if (!Number.isFinite(min) || min < 0) min = Number.NaN;
            if (!Number.isFinite(max) || max < 0) max = Number.NaN;
            if (Number.isNaN(min) && Number.isNaN(max)) {
              go({ minPrice: null, maxPrice: null });
              return;
            }
            if (!Number.isNaN(min) && !Number.isNaN(max) && min > max) [min, max] = [max, min];
            go({
              minPrice: Number.isNaN(min) ? null : String(Math.round(min)),
              maxPrice: Number.isNaN(max) ? null : String(Math.round(max)),
            });
          }}
          className="mt-3 flex items-end gap-1.5"
        >
          <label className="min-w-0 flex-1 text-[11px] font-medium text-muted-foreground">
            Min ৳
            <input
              name="minPrice"
              type="number"
              inputMode="numeric"
              min={0}
              defaultValue={query.minPrice ?? ""}
              placeholder={facets.price.min !== null ? String(Math.floor(facets.price.min)) : "Min"}
              className="field mt-1 h-9 text-xs"
            />
          </label>
          <span className="pb-2 text-xs text-muted-foreground" aria-hidden="true">
            –
          </span>
          <label className="min-w-0 flex-1 text-[11px] font-medium text-muted-foreground">
            Max ৳
            <input
              name="maxPrice"
              type="number"
              inputMode="numeric"
              min={0}
              defaultValue={query.maxPrice ?? ""}
              placeholder={facets.price.max !== null ? String(Math.ceil(facets.price.max)) : "Max"}
              className="field mt-1 h-9 text-xs"
            />
          </label>
          <Button type="submit" size="sm" variant="outline" className="h-9 px-3">
            Go
          </Button>
        </form>
        {query.minPrice || query.maxPrice ? (
          <button
            type="button"
            onClick={() => go({ minPrice: null, maxPrice: null })}
            className="mt-1.5 text-xs font-medium text-primary-ink underline underline-offset-2"
          >
            Clear custom price
          </button>
        ) : null}
      </FilterSection>

      {/* Rating */}
      <FilterSection title="Customer rating">
        <div className="flex flex-col">
          {facets.ratings.map((rating) => (
            <CheckRow
              key={rating.value}
              id={`${idPrefix}-rating-${rating.value.replace(".", "-")}`}
              checked={rating.selected}
              disabled={rating.count === 0 && !rating.selected}
              onChange={() => go({ minRating: rating.selected ? null : rating.value })}
              label={rating.label}
              count={rating.count}
            />
          ))}
        </div>
      </FilterSection>

      {/* Availability & offers */}
      <FilterSection title="Availability & offers">
        <div className="flex flex-col">
          <CheckRow
            id={`${idPrefix}-instock`}
            checked={query.inStock === "1"}
            disabled={facets.availability.inStock.count === 0 && query.inStock !== "1"}
            onChange={() => go({ inStock: query.inStock === "1" ? null : "1" })}
            label="In stock only"
            count={facets.availability.inStock.count}
          />
          <CheckRow
            id={`${idPrefix}-deal`}
            checked={query.deal === "1"}
            disabled={facets.availability.onOffer.count === 0 && query.deal !== "1"}
            onChange={() => go({ deal: query.deal === "1" ? null : "1" })}
            label="On offer"
            count={facets.availability.onOffer.count}
          />
        </div>
      </FilterSection>
    </div>
  );
}

function FilterSection({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border px-4 py-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="tag text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{title}</h3>
        {action}
      </div>
      {hint ? <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{hint}</p> : null}
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

function CheckRow({
  id,
  checked,
  disabled,
  onChange,
  label,
  count,
}: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
  count: number;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "group flex cursor-pointer select-none items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-sm transition-colors hover:bg-accent/70",
        checked && "bg-primary/[0.07] hover:bg-primary/[0.1]",
        disabled && "cursor-not-allowed opacity-45 hover:bg-transparent",
      )}
    >
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="grid size-4 shrink-0 place-items-center rounded-[4px] border border-border-strong bg-surface-1 text-transparent transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-surface-1"
      >
        <Check className="size-3 stroke-[3]" />
      </span>
      <span className={cn("min-w-0 flex-1 truncate leading-snug", checked ? "font-semibold text-foreground" : "text-foreground/90")} title={label}>
        {label}
      </span>
      <span className="tabular shrink-0 font-mono text-[11px] font-medium text-muted-foreground">{count}</span>
    </label>
  );
}

function slugId(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
}

/** Mobile trigger + slide-over filter drawer. */
export function CatalogMobileFilters({ facets, query, categories }: { facets: CatalogFacets; query: CatalogQuery; categories: CategoryOption[] }) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const activeCount = countActiveFilters(query);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const nodes = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus?.();
    };
  }, [open]);

  const resultLabel = useMemo(
    () => `${facets.total.toLocaleString("en-IN")} result${facets.total === 1 ? "" : "s"}`,
    [facets.total],
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-border-strong bg-surface-1 px-3 text-sm font-semibold text-foreground shadow-[0_10px_24px_-20px_rgb(0_0_0/0.5)] hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SlidersHorizontal className="size-4 text-primary-ink" aria-hidden="true" />
        Filters
        {activeCount > 0 ? (
          <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-primary-foreground">
            {activeCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="fixed inset-0 z-[90] lg:hidden" role="dialog" aria-modal="true" aria-labelledby="mobile-filters-title">
          <button
            type="button"
            aria-label="Close filters"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/55"
          />
          <div
            ref={panelRef}
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-border-strong bg-surface-1 shadow-2xl sm:max-w-sm"
          >
            <div className="min-h-0 flex-1 overflow-y-auto">
              <CatalogFilterPanel
                idPrefix="drawer"
                facets={facets}
                query={query}
                categories={categories}
                framed={false}
                inDrawer
                onClose={() => setOpen(false)}
              />
            </div>
            <div className="border-t border-border bg-surface-1 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
              <Button type="button" size="lg" className="w-full" onClick={() => setOpen(false)}>
                Show {resultLabel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
