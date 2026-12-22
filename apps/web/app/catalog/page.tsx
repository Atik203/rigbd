import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";

import { ProductCard } from "@/components/product-card";
import { Button } from "@/components/ui/button";
import { apiServer, type BrandCount, type Category, type ProductsResult } from "@/lib/api";

interface Search {
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: string;
  maxPrice?: string;
  minRating?: string;
  sort?: string;
  page?: string;
}

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1") || 1);
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) qs.set(k, v);
  }
  if (!qs.has("page")) qs.set("page", String(page));
  qs.set("pageSize", "24");

  let result: ProductsResult = { items: [], total: 0, page, pageSize: 24 };
  let categories: Category[] = [];
  let brands: BrandCount[] = [];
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
    // API offline — render empty state.
  }

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const pageLink = (p: number) => {
    const next = new URLSearchParams(qs);
    next.set("page", String(p));
    return `/catalog?${next.toString()}`;
  };
  const activeFilters = [
    params.category ? `category: ${categories.find((c) => c.slug === params.category)?.name ?? params.category}` : null,
    params.brand ? `brand: ${params.brand}` : null,
    params.q ? `“${params.q}”` : null,
  ].filter(Boolean);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <p className="label-mono text-primary">[ Catalog ]</p>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">ALL PARTS</h1>
        <p className="tabular font-mono text-xs uppercase tracking-wider text-muted-foreground">
          {result.total.toLocaleString("en-IN")} products · demo prices illustrative
        </p>
      </div>

      <form
        method="get"
        aria-label="Filter products"
        className="mt-6 rounded-[var(--radius)] border border-foreground/25 bg-card p-4"
      >
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          <SlidersHorizontal aria-hidden="true" className="size-3.5" /> Filter the bench
        </p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Search
            <input
              name="q"
              defaultValue={params.q ?? ""}
              placeholder="Product or brand…"
              className="field"
              autoComplete="off"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Category
            <select name="category" defaultValue={params.category ?? ""} className="field">
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Brand
            <select name="brand" defaultValue={params.brand ?? ""} className="field">
              <option value="">All brands</option>
              {brands.map((b) => (
                <option key={b.brand} value={b.brand}>
                  {b.brand} ({b.products_count})
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Sort
            <select name="sort" defaultValue={params.sort ?? "featured"} className="field">
              <option value="featured">Featured</option>
              <option value="price-asc">Price: Low → High</option>
              <option value="price-desc">Price: High → Low</option>
              <option value="rating">Top rated</option>
              <option value="newest">Newest</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Min price (৳)
            <input type="number" inputMode="numeric" name="minPrice" defaultValue={params.minPrice ?? ""} placeholder="0" className="field" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Max price (৳)
            <input type="number" inputMode="numeric" name="maxPrice" defaultValue={params.maxPrice ?? ""} placeholder="Any" className="field" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Min rating
            <input type="number" inputMode="decimal" name="minRating" defaultValue={params.minRating ?? ""} placeholder="0–5" step="0.1" min="0" max="5" className="field" />
          </label>
          <div className="flex items-end">
            <Button type="submit" className="w-full">Apply filters</Button>
          </div>
        </div>
        {activeFilters.length > 0 ? (
          <p className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Active: {activeFilters.join(" · ")}
            <Link href="/catalog" className="text-primary underline underline-offset-2">Reset</Link>
          </p>
        ) : null}
      </form>

      {result.items.length === 0 ? (
        <div className="mt-10 rounded-[var(--radius)] border border-dashed border-foreground/30 p-10 text-center">
          <p className="font-display text-2xl">NOTHING ON THE BENCH</p>
          <p className="mt-1 text-sm text-muted-foreground">No products match those filters yet.</p>
          <Link href="/catalog" className="mt-3 inline-block font-mono text-xs uppercase tracking-wider underline underline-offset-4">
            Reset filters
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {result.items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-3">
        {page > 1 ? (
          <Link href={pageLink(page - 1)} className="rounded-[var(--radius)] border border-foreground/40 px-3 py-1.5 text-sm hover:bg-accent">
            ← Previous
          </Link>
        ) : null}
        <span className="tabular font-mono text-xs uppercase tracking-wider text-muted-foreground">
          Page {page} / {totalPages}
        </span>
        {page < totalPages ? (
          <Link href={pageLink(page + 1)} className="rounded-[var(--radius)] border border-foreground/40 px-3 py-1.5 text-sm hover:bg-accent">
            Next →
          </Link>
        ) : null}
      </nav>
    </main>
  );
}
