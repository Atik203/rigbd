import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductCard } from "@/components/product-card";
import { ReviewForm } from "@/components/review-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiServer, type ProductDetail, type ProductsResult, type Review } from "@/lib/api";
import { formatBDT, specValueText } from "@/lib/format";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { product } = await apiServer<{ product: ProductDetail; reviews: Review[] }>(
      `/api/v1/products/${slug}`,
    );
    return { title: `${product.name} — RigBd`, description: product.description ?? undefined };
  } catch {
    return { title: "RigBd" };
  }
}

const KEY_SPEC_ORDER = [
  "socket", "chipset", "ram_type", "type", "form_factor", "vram_gb", "length_mm",
  "tdp_w", "recommended_psu_w", "capacity_gb", "wattage", "efficiency", "kind",
  "supported_sockets", "size_inch", "resolution", "refresh_hz",
];

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let data: { product: ProductDetail; reviews: Review[] } | null = null;
  try {
    data = await apiServer(`/api/v1/products/${slug}`);
  } catch {
    notFound();
  }
  if (!data) notFound();
  const { product, reviews } = data!;
  const image = product.image_urls?.[0];
  const specEntries = Object.entries(product.specs ?? {});
  const keySpecs = KEY_SPEC_ORDER.filter((k) => product.specs?.[k] !== undefined);

  let related: ProductsResult["items"] = [];
  try {
    const rel = await apiServer<ProductsResult>(
      `/api/v1/products?category=${encodeURIComponent(product.category_slug)}&pageSize=4&sort=rating`,
    );
    related = rel.items.filter((i) => i.id !== product.id).slice(0, 4);
  } catch {
    related = [];
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <nav className="text-sm text-muted-foreground">
        <Link href="/catalog" className="hover:underline">Catalog</Link>
        {" › "}
        <Link href={`/catalog?category=${product.category_slug}`} className="hover:underline">
          {product.category_name}
        </Link>
        {" › "}
        <span className="text-foreground">{product.name}</span>
      </nav>

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border bg-muted">
          {image ? (
            <Image src={image} alt={product.name} fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" priority />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              Product image coming soon (licensed assignment pending)
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <p className="text-sm uppercase tracking-wide text-muted-foreground">
            {product.brand ?? "Generic"} · {product.category_name}
            {product.seller_shop_name ? ` · ${product.seller_shop_name}` : ""}
          </p>
          <h1 className="text-3xl font-bold tracking-tight">{product.name}</h1>
          <p className="text-sm text-muted-foreground">
            ★ {Number(product.rating_avg).toFixed(1)} ({product.rating_count} reviews) ·{" "}
            {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
          </p>
          <p className="text-3xl font-bold">{formatBDT(product.price)}</p>
          {product.compare_at_price ? (
            <p className="text-sm text-muted-foreground line-through">
              {formatBDT(product.compare_at_price)}
            </p>
          ) : null}

          {keySpecs.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-2">
              {keySpecs.slice(0, 6).map((k) => (
                <span key={k} className="rounded-full border px-3 py-1 text-xs">
                  {k.replaceAll("_", " ")}: {specValueText(product.specs[k])}
                </span>
              ))}
            </div>
          ) : null}

          <div className="flex gap-3 pt-4">
            <Button size="lg" disabled aria-disabled title="Cart arrives in Phase 2">
              Add to cart (Phase 2)
            </Button>
            <Link
              href={`/catalog?brand=${encodeURIComponent(product.brand ?? "")}`}
              className={buttonVariants({ size: "lg", variant: "outline" })}
            >
              More from this brand
            </Link>
          </div>
          <p className="text-xs text-muted-foreground">
            Demo store: prices and stock are illustrative. Verify current specs before purchase.
          </p>
        </div>
      </div>

      {product.description ? (
        <section className="mt-10">
          <h2 className="text-xl font-semibold">Overview</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {product.description}
          </p>
        </section>
      ) : null}

      {specEntries.length > 0 ? (
        <section className="mt-10">
          <h2 className="text-xl font-semibold">Specifications</h2>
          <div className="mt-3 overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <tbody>
                {specEntries.map(([k, v]) => (
                  <tr key={k} className="border-b last:border-0">
                    <th className="w-56 bg-muted/50 px-4 py-2 text-left font-medium capitalize">
                      {k.replaceAll("_", " ")}
                    </th>
                    <td className="px-4 py-2">{specValueText(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Specifications shown from catalog data; check the manufacturer page for the
            authoritative sheet.
          </p>
        </section>
      ) : null}

      <section className="mt-10 grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="text-xl font-semibold">Reviews ({reviews.length})</h2>
          <div className="mt-3 flex flex-col gap-3">
            {reviews.length === 0 ? (
              <p className="text-sm text-muted-foreground">No reviews yet — be the first.</p>
            ) : (
              reviews.map((r) => (
                <article key={r.id} className="rounded-lg border p-3">
                  <p className="text-sm font-medium">
                    {r.reviewer_name} · ★ {r.rating}/5
                  </p>
                  {r.comment ? <p className="mt-1 text-sm text-muted-foreground">{r.comment}</p> : null}
                </article>
              ))
            )}
          </div>
        </div>
        <ReviewForm productId={product.id} />
      </section>

      {related.length > 0 ? (
        <section className="mt-12">
          <h2 className="text-xl font-semibold">Related products</h2>
          <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
