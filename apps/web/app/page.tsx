import Link from "next/link";

import { ProductCard } from "@/components/product-card";
import { buttonVariants } from "@/components/ui/button";
import { apiServer, type Category, type ProductsResult } from "@/lib/api";

export default async function HomePage() {
  let categories: Category[] = [];
  let featured: ProductsResult["items"] = [];
  try {
    const [cats, prods] = await Promise.all([
      apiServer<{ categories: Category[] }>("/api/v1/categories"),
      apiServer<ProductsResult>("/api/v1/products?page=1&pageSize=8&sort=rating"),
    ]);
    categories = cats.categories;
    featured = prods.items;
  } catch {
    // API offline during scaffold demo — render static shell.
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <section className="flex flex-col items-start gap-4">
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          Tech shop today. Your custom PC, verified tomorrow.
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Shop components, laptops, monitors, gaming gear and gadgets from demo
          sellers — or describe your budget and use case and get a
          compatibility-verified build (Build Advisor arrives in Phase 3).
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/catalog" className={buttonVariants({ size: "lg" })}>
            Browse catalog
          </Link>
          <Link href="/catalog?category=processor" className={buttonVariants({ size: "lg", variant: "outline" })}>
            Shop components
          </Link>
        </div>
      </section>

      {categories.length > 0 ? (
        <section className="mt-12">
          <h2 className="text-xl font-semibold">Shop by category</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/catalog?category=${c.slug}`}
                className="rounded-full border px-3 py-1.5 text-sm hover:bg-accent"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {featured.length > 0 ? (
        <section className="mt-12">
          <h2 className="text-xl font-semibold">Top-rated right now</h2>
          <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : (
        <p className="mt-12 text-sm text-muted-foreground">
          Catalog is loading from the API — start it with <code>pnpm dev:api</code> and
          seed with <code>pnpm seed</code>.
        </p>
      )}
    </main>
  );
}
