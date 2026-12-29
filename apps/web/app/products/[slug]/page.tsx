import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight, Cpu, CreditCard, MapPin, ShieldCheck, Truck } from "lucide-react";

import { AddToCart } from "@/components/add-to-cart";
import { FeatureStory } from "@/components/pdp/bench/feature-story";
import { CompareTable } from "@/components/pdp/compare-table";
import { DealCountdown } from "@/components/pdp/deal-countdown";
import { GalleryStage } from "@/components/pdp/gallery-stage";
import { MobileBuyBar } from "@/components/pdp/mobile-buy-bar";
import { RecentlyViewed } from "@/components/pdp/recently-viewed";
import { ReviewsExplorer } from "@/components/pdp/reviews-explorer";
import { SpecSheet } from "@/components/pdp/spec-sheet";
import { SpecStory, storyNavLabel } from "@/components/pdp/spec-story";
import { PdpSubNav, type SubNavItem } from "@/components/pdp/sub-nav";
import { ProductCard } from "@/components/product-card";
import { buttonVariants } from "@/components/ui/button";
import { Price } from "@/components/ui/price";
import { RatingStars } from "@/components/ui/rating-stars";
import { SectionHeader, SectionLink } from "@/components/ui/section-header";
import {
  apiServerCached,
  type ProductDetail,
  type ProductDetailResult,
  type ProductListItem,
  type ProductsResult,
} from "@/lib/api";
import { categoryMeta } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { getOffer } from "@/lib/offers";
import { buildBenchModel, buildBenchSteps } from "@/lib/pdp/bench-model";
import { buildGenericHighlights, buildHighlights } from "@/lib/pdp/highlights";
import { DEFAULT_STORY_CONFIG, PDP_STORY_CONFIG, buildSpecGroups, keySpecsFor } from "@/lib/pdp/specs";
import {
  ORGANIZATION_ID,
  SITE_NAME,
  SITE_URL,
  absoluteImageUrl,
  absoluteUrl,
  breadcrumbNode,
  graphJsonLd,
  jsonLdString,
  openGraphFor,
  twitterFor,
} from "@/lib/seo";
import { getNonce } from "@/lib/server/nonce";
import { cn } from "@/lib/utils";

const COMPONENT_SLUGS = new Set(["processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"]);

function hasSpecValue(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/** Pick up to three same-department peers that share at least one spec key, nearest in price first. */
function pickPeers(product: ProductDetail, pool: ProductListItem[]): ProductListItem[] {
  const currentSpecs = product.specs ?? {};
  const currentKeys = Object.keys(currentSpecs).filter((key) => hasSpecValue(currentSpecs[key]));
  if (currentKeys.length < 2) return [];
  const currentPrice = Number(product.price);
  return pool
    .filter((peer) => {
      if (peer.id === product.id) return false;
      const specs = peer.specs ?? {};
      return currentKeys.some((key) => hasSpecValue(specs[key]));
    })
    .map((peer) => {
      const priceGap = Math.abs(Number(peer.price) - currentPrice);
      const stockBonus = peer.stock > 0 ? currentPrice * 0.15 : 0;
      const specOverlap = currentKeys.filter((key) => hasSpecValue(peer.specs?.[key])).length;
      return { peer, score: priceGap - stockBonus - specOverlap * currentPrice * 0.05 };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((entry) => entry.peer);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { product } = await apiServerCached<ProductDetailResult>(`/api/v1/products/${slug}`, { revalidate: 60 });
    const path = `/products/${product.slug}`;
    const price = Number(product.price);
    const baseDescription =
      product.description?.trim() || `${product.name} — specifications, availability and reviews at RigBd.`;
    const priceLabel = `৳${price.toLocaleString("en-IN")}${product.stock > 0 ? " · in stock" : ""}`;
    const description = `${baseDescription.slice(0, 118)} — ${priceLabel}, Cash on Delivery across Bangladesh.`.slice(0, 160);
    // Social cards always use the branded RigBd cover: hotlinked reference photos can be blocked by their hosts.
    return {
      title: product.name,
      description,
      keywords: [product.name, product.brand ?? "", product.category_name, "price in Bangladesh", "RigBd"].filter(Boolean),
      alternates: { canonical: path },
      openGraph: openGraphFor({ title: `${product.name} — RigBd`, description, path }),
      twitter: twitterFor({ title: `${product.name} — RigBd`, description }),
    };
  } catch {
    return { title: "Product not found", robots: { index: false, follow: true } };
  }
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const nonce = await getNonce();
  const { slug } = await params;
  let data: ProductDetailResult | null = null;
  try {
    data = await apiServerCached<ProductDetailResult>(`/api/v1/products/${slug}`, { revalidate: 60 });
  } catch {
    notFound();
  }
  if (!data) notFound();

  const { product, reviews, review_summary } = data;
  const categorySlug = product.category_slug;
  const categoryName = product.category_name;
  const meta = categoryMeta(categorySlug, categoryName);

  const poolResult = await Promise.allSettled([
    apiServerCached<ProductsResult>(
      `/api/v1/products?category=${encodeURIComponent(categorySlug)}&page=1&pageSize=100&sort=rating`,
      { revalidate: 120 },
    ),
  ]);
  const pool = poolResult[0].status === "fulfilled" ? poolResult[0].value.items : [];
  const related = pool.filter((item) => item.id !== product.id).slice(0, 4);
  const peers = pickPeers(product, pool);

  const offer = getOffer(product.price, product.compare_at_price, product.deal_ends_at);
  const keySpecs = keySpecsFor(product);
  const builtHighlights = buildHighlights(product);
  const highlights = (builtHighlights.length > 0 ? builtHighlights : buildGenericHighlights(product)).slice(0, 3);
  const groups = buildSpecGroups(product);
  const hasSpecs = Object.keys(product.specs ?? {}).some((key) => hasSpecValue(product.specs[key]));
  const isComponent = COMPONENT_SLUGS.has(categorySlug);
  const hasOverview = Boolean(product.description) || highlights.length > 0;
  const bench = buildBenchModel(product);
  const benchSteps = bench ? buildBenchSteps(bench) : [];
  const storyConfig = PDP_STORY_CONFIG[categorySlug] ?? DEFAULT_STORY_CONFIG;

  const subNavItems: SubNavItem[] = [
    ...(hasOverview ? [{ id: "overview", label: "Overview" }] : []),
    { id: "story", label: storyNavLabel(product) },
    { id: "specifications", label: "Specifications" },
    { id: "reviews", label: "Reviews" },
    ...(peers.length > 0 ? [{ id: "compare", label: "Compare" }] : []),
    ...(related.length > 0 ? [{ id: "similar", label: "Similar" }] : []),
  ];

  const productPath = `/products/${product.slug}`;
  const productNode = {
    "@type": "Product",
    "@id": `${absoluteUrl(productPath)}#product`,
    name: product.name,
    image: (product.image_urls ?? []).filter(Boolean).map((url) => absoluteImageUrl(url)),
    description: product.description ?? undefined,
    sku: product.id,
    category: categoryName,
    url: absoluteUrl(productPath),
    brand: { "@type": "Brand", name: product.brand ?? "Unbranded" },
    offers: {
      "@type": "Offer",
      priceCurrency: "BDT",
      price: Number(product.price),
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      url: absoluteUrl(productPath),
      seller: { "@id": ORGANIZATION_ID, "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    },
    ...(product.rating_count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(product.rating_avg),
            reviewCount: product.rating_count,
          },
        }
      : {}),
  };
  const breadcrumb = breadcrumbNode([
    { name: "Home", path: "/" },
    { name: "Catalog", path: "/catalog" },
    { name: meta.label, path: `/catalog?category=${categorySlug}` },
    { name: product.name, path: productPath },
  ]);
  const jsonLd = graphJsonLd([productNode, breadcrumb]);

  return (
    <main className="pb-24 lg:pb-8">
      <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />

      <div className="container-page pt-4 sm:pt-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Link href="/" className="hover:text-foreground">
            Home
          </Link>
          <ChevronRight className="size-3.5" aria-hidden="true" />
          <Link href="/catalog" className="hover:text-foreground">
            Catalog
          </Link>
          <ChevronRight className="size-3.5" aria-hidden="true" />
          <Link href={`/catalog?category=${categorySlug}`} className="hover:text-foreground">
            {meta.label}
          </Link>
          <ChevronRight className="size-3.5" aria-hidden="true" />
          <span className="line-clamp-1 max-w-[220px] text-foreground sm:max-w-md" aria-current="page">
            {product.name}
          </span>
        </nav>
      </div>

      {/* Hero: gallery + buy box */}
      <div className="container-page grid gap-8 pb-8 pt-5 lg:grid-cols-12 lg:gap-10 lg:pt-7">
        <div className="min-w-0 lg:col-span-7">
          <GalleryStage images={product.image_urls ?? []} name={product.name} stock={product.stock} offer={offer} />
        </div>

        <section id="buy" className="pdp-anchor min-w-0 lg:col-span-5" aria-label="Purchase options">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {product.brand ? (
              <Link
                href={`/catalog?brand=${encodeURIComponent(product.brand)}`}
                prefetch={false}
                className="tag font-semibold text-primary-ink hover:underline"
              >
                {product.brand}
              </Link>
            ) : null}
            {product.brand ? <span className="text-border-strong">/</span> : null}
            <Link href={`/catalog?category=${categorySlug}`} className="font-medium text-muted-foreground hover:text-foreground">
              {categoryName}
            </Link>
          </div>

          <h1 className="mt-2 font-display text-3xl font-bold leading-[1.05] tracking-tight sm:text-4xl lg:text-[2.5rem]">
            {product.name}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
            {product.rating_count > 0 ? (
              <a href="#reviews" className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
                <RatingStars value={Number(product.rating_avg)} size="sm" />
                <span className="font-mono font-semibold text-foreground">{Number(product.rating_avg).toFixed(1)}</span>
                <span className="underline underline-offset-2">({product.rating_count} reviews)</span>
              </a>
            ) : (
              <a href="#reviews" className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
                No reviews yet — write one
              </a>
            )}
            <span className="hidden h-4 w-px bg-border sm:block" aria-hidden="true" />
            {product.stock > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-success">
                <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                {product.stock <= 5 ? `Only ${product.stock} left in stock` : "In stock"}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-destructive">
                <span className="size-1.5 rounded-full bg-destructive" aria-hidden="true" />
                Out of stock
              </span>
            )}
          </div>

          <div className="mt-4 border-y border-border py-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <Price
                value={product.price}
                compareAt={product.compare_at_price}
                endsAt={product.deal_ends_at}
                size="xl"
                showCompare
              />
              <span className="text-xs text-muted-foreground">Inclusive of all taxes</span>
            </div>
            {offer.onSale ? (
              <p className="mt-2 text-sm font-semibold text-sale">
                Save {formatBDT(offer.savings)} ({offer.discountPct}% off)
                {offer.compareAt !== null ? (
                  <span className="font-normal text-muted-foreground"> · Regular price {formatBDT(offer.compareAt)}</span>
                ) : null}
              </p>
            ) : null}
            {offer.onSale && offer.endsAt ? (
              <div className="mt-2">
                <DealCountdown endsAt={offer.endsAt} />
              </div>
            ) : null}
          </div>

          {keySpecs.length > 0 ? (
            <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {keySpecs.map((spec) => (
                <div key={spec.key} className="rounded-[var(--radius-control)] border border-border bg-surface-2/50 px-3 py-2.5">
                  <dt className="text-[11px] font-medium leading-tight text-muted-foreground">{spec.label}</dt>
                  <dd className="mt-1 truncate font-mono text-sm font-semibold text-foreground" title={spec.value}>
                    {spec.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          <div className="mt-5">
            <AddToCart productId={product.id} stock={product.stock} />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {product.brand ? (
              <Link
                href={`/catalog?brand=${encodeURIComponent(product.brand)}`}
                prefetch={false}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                More from {product.brand}
              </Link>
            ) : null}
            {isComponent ? (
              <>
                <Link
                  href={`/pc-builder?pin=${product.slug}`}
                  prefetch={false}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "border-primary/50 text-primary-ink")}
                >
                  <Cpu aria-hidden="true" />
                  Build around this part
                </Link>
                <Link
                  href="/build-advisor"
                  prefetch={false}
                  className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-primary-ink")}
                >
                  <ShieldCheck aria-hidden="true" />
                  Check in Build Advisor
                </Link>
              </>
            ) : null}
          </div>

          <ul className="mt-5 flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-border bg-surface-1 p-4 text-sm">
            <li className="flex items-start gap-3">
              <Truck className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
              <span>
                <span className="font-semibold">Delivery across Bangladesh</span>
                <span className="block text-xs text-muted-foreground">
                  Inside Dhaka ৳80 · Outside Dhaka ৳130 · Cash on Delivery available
                </span>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <CreditCard className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
              <span>
                <span className="font-semibold">Pay Cash on Delivery or by card</span>
                <span className="block text-xs text-muted-foreground">Card payments processed securely by Stripe</span>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
              <span>
                <span className="font-semibold">Sold and shipped by RigBd</span>
                <span className="block text-xs text-muted-foreground">Genuine stock · Dhaka, Bangladesh</span>
              </span>
            </li>
          </ul>
        </section>
      </div>

      <PdpSubNav items={subNavItems} price={offer.price} outOfStock={product.stock <= 0} />

      {hasOverview ? (
        <section id="overview" className="pdp-anchor container-page pt-10 sm:pt-14" aria-labelledby="overview-title">
          <SectionHeader id="overview-title" title="Overview" />
          {product.description ? (
            <p className="mt-4 max-w-3xl text-base leading-relaxed text-foreground/90">{product.description}</p>
          ) : null}
          {highlights.length > 0 ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {highlights.map((h) => (
                <article key={h.title} className="rounded-[var(--radius-card)] border border-border bg-surface-1 p-4">
                  <span className="block h-0.5 w-7 bg-primary" aria-hidden="true" />
                  <h3 className="mt-3 text-base font-semibold leading-snug">{h.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{h.body}</p>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <div className={hasOverview ? "mt-10 sm:mt-14" : ""}>
        {bench && benchSteps.length >= 2 ? (
          <FeatureStory
            model={bench}
            steps={benchSteps}
            title={storyConfig.storyTitle}
            intro={storyConfig.storyIntro}
          />
        ) : (
          <SpecStory product={product} />
        )}
      </div>

      <section id="specifications" className="pdp-anchor container-page pt-12 sm:pt-16" aria-labelledby="specifications-title">
        <SectionHeader
          id="specifications-title"
          title="Specifications"
          description="The full specification sheet for this product — every listed field from the catalog record, grouped for scanning."
        />
        <div className="mt-5">
          <SpecSheet productName={product.name} groups={groups} hasSpecs={hasSpecs} />
        </div>
      </section>

      <section id="reviews" className="pdp-anchor container-page pt-12 sm:pt-16" aria-labelledby="reviews-title">
        <SectionHeader
          id="reviews-title"
          title={`Reviews${review_summary.total > 0 ? ` (${review_summary.total})` : ""}`}
          description="Ratings and notes from RigBd shoppers."
        />
        <div className="mt-5">
          <ReviewsExplorer
            productId={product.id}
            reviews={reviews}
            summary={review_summary}
            ratingAvg={Number(product.rating_avg)}
          />
        </div>
      </section>

      {peers.length > 0 ? (
        <section id="compare" className="pdp-anchor container-page pt-12 sm:pt-16" aria-labelledby="compare-title">
          <SectionHeader
            id="compare-title"
            title="Compare with similar"
            description={`How this ${meta.shortLabel.toLowerCase()} lines up against other options in the catalog.`}
          />
          <div className="mt-5">
            <CompareTable product={product} peers={peers} />
          </div>
        </section>
      ) : null}

      {related.length > 0 ? (
        <section id="similar" className="pdp-anchor container-page pt-12 sm:pt-16" aria-labelledby="similar-title">
          <SectionHeader
            id="similar-title"
            title={`More in ${meta.label}`}
            action={
              <SectionLink href={`/catalog?category=${categorySlug}&sort=rating`}>
                View all <ArrowRight className="size-4" aria-hidden="true" />
              </SectionLink>
            }
          />
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}

      <RecentlyViewed
        current={{
          slug: product.slug,
          name: product.name,
          brand: product.brand,
          price: product.price,
          image: product.image_urls?.[0] ?? null,
          category: categoryName,
        }}
      />

      <MobileBuyBar
        productId={product.id}
        stock={product.stock}
        price={offer.price}
        compareAt={offer.compareAt}
        endsAt={offer.endsAt}
      />
    </main>
  );
}
