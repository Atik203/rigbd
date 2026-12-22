import Link from "next/link";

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
    // API offline — render empty state with filters disabled-ish.
  }

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const pageLink = (p: number) => {
    const next = new URLSearchParams(qs);
    next.set("page", String(p));
    return `/catalog?${next.toString()}`;
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Catalog</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {result.total.toLocaleString("en-IN")} products · demo prices are illustrative
      </p>

      <form method="get" className="mt-6 grid grid-cols-2 gap-3 rounded-lg border p-4 md:grid-cols-4">
        <input
          name="q"
          defaultValue={params.q ?? ""}
          placeholder="Search products or brands…"
          className="rounded-md border bg-background px-3 py-2 text-sm"
        />
        <select name="category" defaultValue={params.category ?? ""} className="rounded-md border bg-background px-3 py-2 text-sm">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        <select name="brand" defaultValue={params.brand ?? ""} className="rounded-md border bg-background px-3 py-2 text-sm">
          <option value="">All brands</option>
          {brands.map((b) => (
            <option key={b.brand} value={b.brand}>
              {b.brand} ({b.products_count})
            </option>
          ))}
        </select>
        <select name="sort" defaultValue={params.sort ?? "featured"} className="rounded-md border bg-background px-3 py-2 text-sm">
          <option value="featured">Featured</option>
          <option value="price-asc">Price: Low to High</option>
          <option value="price-desc">Price: High to Low</option>
          <option value="rating">Top rated</option>
          <option value="newest">Newest</option>
        </select>
        <input type="number" name="minPrice" defaultValue={params.minPrice ?? ""} placeholder="Min price (৳)" className="rounded-md border bg-background px-3 py-2 text-sm" />
        <input type="number" name="maxPrice" defaultValue={params.maxPrice ?? ""} placeholder="Max price (৳)" className="rounded-md border bg-background px-3 py-2 text-sm" />
        <input type="number" name="minRating" defaultValue={params.minRating ?? ""} placeholder="Min rating (0–5)" step="0.1" min="0" max="5" className="rounded-md border bg-background px-3 py-2 text-sm" />
        <Button type="submit">Apply filters</Button>
      </form>

      {result.items.length === 0 ? (
        <p className="mt-10 text-center text-muted-foreground">
          No products match those filters yet.
        </p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {result.items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      <nav className="mt-8 flex items-center justify-center gap-3 text-sm">
        {page > 1 ? (
          <Link href={pageLink(page - 1)} className="rounded-md border px-3 py-1.5 hover:bg-accent">
            Previous
          </Link>
        ) : null}
        <span>
          Page {page} of {totalPages}
        </span>
        {page < totalPages ? (
          <Link href={pageLink(page + 1)} className="rounded-md border px-3 py-1.5 hover:bg-accent">
            Next
          </Link>
        ) : null}
      </nav>
    </main>
  );
}
