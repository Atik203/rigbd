import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck, Star } from "lucide-react";

import { AddToCart } from "@/components/add-to-cart";
import { ProductCard } from "@/components/product-card";
import { ProductImage } from "@/components/product-image";
import { ReviewForm } from "@/components/review-form";
import { buttonVariants } from "@/components/ui/button";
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
  const isComponent = ["processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"].includes(
    product.category_slug,
  );

  let related: ProductsResult["items"] = [];
  try {
    const rel = await apiServer<ProductsResult>(
      `/api/v1/products?category=${encodeURIComponent(product.category_slug)}&pageSize=5&sort=rating`,
    );
    related = rel.items.filter((i) => i.id !== product.id).slice(0, 4);
  } catch {
    related = [];
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
        <Link href="/catalog" className="hover:text-foreground">Catalog</Link>
        <span className="mx-2 text-primary">/</span>
        <Link href={`/catalog?category=${product.category_slug}`} className="hover:text-foreground">
          {product.category_name}
        </Link>
        <span className="mx-2 text-primary">/</span>
        <span className="text-foreground">{product.name}</span>
      </nav>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="rise">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius)] border border-foreground/25 bg-white">
            <ProductImage
              src={image}
              alt={product.name}
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-contain p-6"
              priority
            />
            <span className="absolute left-3 top-3 rounded-[var(--radius)] border border-foreground/20 bg-background/90 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em]">
              {product.category_name}
            </span>
          </div>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            Demo imagery · check the manufacturer page for the authoritative sheet
          </p>
        </div>

        <div className="rise flex flex-col gap-4" style={{ ["--d" as string]: 1 }}>
          <p className="label-mono text-primary">
            {product.brand ?? "Unbranded"}
            {product.seller_shop_name ? ` · Sold by ${product.seller_shop_name}` : ""}
          </p>
          <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{product.name}</h1>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Star aria-hidden="true" className="size-3.5 fill-primary text-primary" />
              <span className="tabular font-semibold text-foreground">{Number(product.rating_avg).toFixed(1)}</span>
              <span className="tabular">({product.rating_count} reviews)</span>
            </span>
            <span className={product.stock > 0 ? "text-success" : "text-destructive"}>
              {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
            </span>
          </div>

          <div className="flex items-baseline gap-3 border-y border-foreground/20 py-4">
            <p className="tabular font-mono text-4xl font-bold leading-none">{formatBDT(product.price)}</p>
            {product.compare_at_price ? (
              <p className="tabular font-mono text-sm text-muted-foreground line-through">
                {formatBDT(product.compare_at_price)}
              </p>
            ) : null}
            <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Demo price</span>
          </div>

          {keySpecs.length > 0 ? (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border border-foreground/20 bg-foreground/15 sm:grid-cols-3">
              {(() => {
                const cells: Array<{ label: string; value: string }> = keySpecs.slice(0, 6).map((k) => ({
                  label: k.replaceAll("_", " "),
                  value: specValueText(product.specs[k]),
                }));
                // Fill the last row so no empty grey cell shows in the 3-col grid.
                const fillers = [
                  { label: "Department", value: product.category_name },
                  { label: "Sold by", value: product.seller_shop_name ?? "RigBd" },
                ];
                let f = 0;
                while (cells.length % 3 !== 0 && cells.length < 9 && f < fillers.length) {
                  cells.push(fillers[f++]);
                }
                return cells.map((c) => (
                  <div key={c.label} className="bg-card px-3 py-2">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{c.label}</dt>
                    <dd className="mt-0.5 truncate text-sm font-semibold" title={c.value}>
                      {c.value}
                    </dd>
                  </div>
                ));
              })()}
            </dl>
          ) : null}

          <AddToCart productId={product.id} stock={product.stock} />

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={`/catalog?brand=${encodeURIComponent(product.brand ?? "")}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              More from {product.brand ?? "this brand"}
            </Link>
            {isComponent ? (
              <Link href="/build-advisor" className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-primary underline underline-offset-4">
                <ShieldCheck aria-hidden="true" className="size-3.5" /> Check in Build Advisor
              </Link>
            ) : null}
          </div>

          <p className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.1em] text-muted-foreground">
            Demo store: prices &amp; stock illustrative · verify current specs before purchase
          </p>
        </div>
      </div>

      {product.description ? (
        <section className="mt-12">
          <p className="label-mono text-primary">[ 01 ] Overview</p>
          <h2 className="mt-1 font-display text-2xl">WHAT IT IS</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {product.description}
          </p>
        </section>
      ) : null}

      {specEntries.length > 0 ? (
        <section className="mt-10">
          <p className="label-mono text-primary">[ 02 ] Specifications</p>
          <h2 className="mt-1 font-display text-2xl">FULL SPEC SHEET</h2>
          <div className="mt-4 overflow-hidden rounded-[var(--radius)] border border-foreground/25">
            <table className="w-full text-sm">
              <tbody>
                {specEntries.map(([k, v]) => (
                  <tr key={k} className="border-b border-foreground/15 last:border-0 odd:bg-card even:bg-card/50">
                    <th scope="row" className="w-56 px-4 py-2.5 text-left align-top font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                      {k.replaceAll("_", " ")}
                    </th>
                    <td className="break-words px-4 py-2.5">{specValueText(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="mt-12 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="label-mono text-primary">[ 03 ] Reviews</p>
          <h2 className="mt-1 font-display text-2xl">WHAT BUILDERS SAY ({reviews.length})</h2>
          <div className="mt-4 flex flex-col gap-3">
            {reviews.length === 0 ? (
              <p className="rounded-[var(--radius)] border border-dashed border-foreground/30 p-4 text-sm text-muted-foreground">
                No reviews yet — be the first.
              </p>
            ) : (
              reviews.map((r) => (
                <article key={r.id} className="rounded-[var(--radius)] border border-foreground/20 bg-card p-4">
                  <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                    <span>{r.reviewer_name}</span>
                    <span className="font-mono text-xs text-primary">★ {r.rating}/5</span>
                  </p>
                  {r.comment ? <p className="mt-1.5 text-sm text-muted-foreground">{r.comment}</p> : null}
                </article>
              ))
            )}
          </div>
        </div>
        <ReviewForm productId={product.id} />
      </section>

      {related.length > 0 ? (
        <section className="mt-14 border-t border-foreground/20 pt-10">
          <p className="label-mono text-primary">[ 04 ] Related</p>
          <h2 className="mt-1 font-display text-2xl">FROM THE SAME DEPARTMENT</h2>
          <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
