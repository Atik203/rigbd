import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronDown, CreditCard, ShieldCheck, Store, Truck } from "lucide-react";

import { ScrollRail } from "@/components/ui/scroll-rail";
import { BoardTraces } from "@/components/board-traces";
import { HeroBoardStage } from "@/components/home/hero-board-stage";
import { HomeHero } from "@/components/home/home-hero";
import { ProductTabs, type ProductTab } from "@/components/home/product-tabs";
import { ProductImage } from "@/components/product-image";
import { ProductCard } from "@/components/product-card";
import { Price } from "@/components/ui/price";
import { SectionHeader, SectionLink } from "@/components/ui/section-header";
import {
  apiServerCached,
  type Banner,
  type BrandCount,
  type Category,
  type HomeMerchandising,
  type ProductListItem,
  type ProductsResult,
} from "@/lib/api";
import { categoryMeta } from "@/lib/catalog";
import { getNonce } from "@/lib/server/nonce";
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  OG_IMAGE,
  graphJsonLd,
  jsonLdString,
  organizationNode,
  websiteNode,
} from "@/lib/seo";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: { absolute: DEFAULT_TITLE },
  description: DEFAULT_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "RigBd",
    url: "/",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [{ url: OG_IMAGE.url, width: OG_IMAGE.width, height: OG_IMAGE.height, alt: OG_IMAGE.alt }],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [OG_IMAGE.url],
  },
};

const VALUE_ITEMS = [
  { icon: Truck, title: "Delivery across Bangladesh", note: "Inside Dhaka ৳80 · Outside Dhaka ৳130" },
  { icon: ShieldCheck, title: "RigCheck-verified builds", note: "Socket, power and clearance proven" },
  { icon: CreditCard, title: "Cash on Delivery or Card", note: "Pay on arrival or securely via Stripe" },
  { icon: Store, title: "One store, one order", note: "Genuine stock, shipped by RigBd" },
];

const STEPS = [
  {
    title: "Describe it",
    body: "Say what you need in Bangla or English — budget, use case and preferences.",
  },
  {
    title: "Confirm the brief",
    body: "Edit anything the AI got wrong before a single part is chosen.",
  },
  {
    title: "RigCheck proves it",
    body: "Socket, memory type, PSU headroom, clearance, stock and budget are checked before checkout.",
  },
];

const FAQS = [
  {
    q: "How much does delivery cost?",
    a: "Delivery is ৳80 inside Dhaka and ৳130 outside Dhaka. We deliver across Bangladesh, and you can pay Cash on Delivery or by card online.",
  },
  {
    q: "How do offers work?",
    a: "Live offers are price cuts with a fixed end date. The sale price applies at checkout; once an offer ends, the regular price is shown again.",
  },
  {
    q: "What does RigCheck verify?",
    a: "RigCheck checks CPU socket and chipset compatibility, memory type, cooler and case clearance, PSU headroom, stock and your budget before a build can be added to your cart.",
  },
  {
    q: "How can I pay?",
    a: "Card payments are processed securely by Stripe. Orders are confirmed once payment succeeds.",
  },
];

const BLOCKED_BRANDS = new Set([
  "pc",
  "laptop",
  "gaming",
  "usb",
  "wireless",
  "wired",
  "black",
  "white",
  "generic",
  "rgb",
]);

function settled<T>(result: PromiseSettledResult<T>, fallback: T): T {
  return result.status === "fulfilled" ? result.value : fallback;
}

const PROMO_THEME: Record<Banner["theme"], string> = {
  board: "border-board-line bg-board text-board-fg",
  ink: "border-[#1f4638] bg-[#071b14] text-board-fg",
  copper: "border-transparent bg-primary text-primary-foreground",
  silkscreen: "border-border bg-surface-1 text-foreground",
};

export default async function HomePage() {
  const nonce = await getNonce();
  // Public data is cached in Next's Data Cache (60-300 s): one API call per URL per
  // window instead of 8-9 invocations on every SSR render / crawler hit.
  const [merchRes, catsRes, brandsRes, topRes, newRes, budgetRes, gpuRes, laptopRes] = await Promise.allSettled([
    apiServerCached<HomeMerchandising>("/api/v1/merchandising/home", { revalidate: 60 }),
    apiServerCached<{ categories: Category[] }>("/api/v1/categories", { revalidate: 300 }),
    apiServerCached<{ brands: BrandCount[] }>("/api/v1/brands", { revalidate: 300 }),
    apiServerCached<ProductsResult>("/api/v1/products?page=1&pageSize=10&sort=rating", { revalidate: 60 }),
    apiServerCached<ProductsResult>("/api/v1/products?page=1&pageSize=10&sort=newest", { revalidate: 60 }),
    apiServerCached<ProductsResult>("/api/v1/products?page=1&pageSize=10&maxPrice=15000&sort=rating", { revalidate: 60 }),
    apiServerCached<ProductsResult>("/api/v1/products?page=1&pageSize=3&category=graphics-card&sort=rating", { revalidate: 60 }),
    apiServerCached<ProductsResult>("/api/v1/products?page=1&pageSize=3&category=laptop&sort=rating", { revalidate: 60 }),
  ]);

  const merch = settled(merchRes, { banners: [], deals: [], counts: { products: 0, categories: 0 } });
  const categories = settled(catsRes, { categories: [] }).categories ?? [];
  const rawBrands = settled(brandsRes, { brands: [] }).brands ?? [];
  const top = settled(topRes, { items: [], total: 0, page: 1, pageSize: 10 });
  const fresh = settled(newRes, { items: [], total: 0, page: 1, pageSize: 10 });
  const budget = settled(budgetRes, { items: [], total: 0, page: 1, pageSize: 10 });
  const gpus = settled(gpuRes, { items: [], total: 0, page: 1, pageSize: 3 }).items;
  const laptops = settled(laptopRes, { items: [], total: 0, page: 1, pageSize: 3 }).items;

  const heroBanners = (merch.banners ?? []).filter((b) => b.placement === "home_hero");
  const promos = (merch.banners ?? []).filter((b) => b.placement === "home_promo").slice(0, 2);
  const deals = merch.deals ?? [];
  const counts = {
    products: merch.counts?.products || top.total || 0,
    categories: merch.counts?.categories || categories.length || 0,
  };
  const brands = rawBrands
    .filter((b) => b.brand && !BLOCKED_BRANDS.has(b.brand.toLowerCase()))
    .slice(0, 16);

  const tabs: ProductTab[] = [
    { id: "top-rated", label: "Top rated", products: top.items ?? [] },
    { id: "new-arrivals", label: "New arrivals", products: fresh.items ?? [] },
    { id: "budget", label: "Under ৳15,000", products: budget.items ?? [] },
  ];

  return (
    <main>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: jsonLdString(graphJsonLd([organizationNode(), websiteNode()])) }}
      />
      <HomeHero banners={heroBanners} counts={counts} visual={<HeroBoardStage />} />

      {/* Value strip — overlaps the hero band bottom edge */}
      <div className="container-page relative z-10 -mt-10 sm:-mt-12">
        <ul className="grid gap-px overflow-hidden rounded-[var(--radius-panel)] border border-border bg-border shadow-[0_22px_50px_-34px_rgb(3_15_11/0.55)] sm:grid-cols-2 lg:grid-cols-4">
          {VALUE_ITEMS.map((item) => (
            <li key={item.title} className="flex items-start gap-3 bg-surface-1 px-4 py-4 sm:px-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] bg-primary-soft text-primary-ink">
                <item.icon className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{item.title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{item.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Departments */}
      {categories.length > 0 ? (
        <section className="container-page py-12 sm:py-16" aria-labelledby="departments-title">
          <SectionHeader
            id="departments-title"
            title="Shop by department"
            description="Twenty departments, from the first CPU to the final cable."
            action={
              <SectionLink href="/catalog">
                All products <ArrowRight className="size-4" aria-hidden="true" />
              </SectionLink>
            }
          />
          <ul className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {categories.map((c) => {
              const meta = categoryMeta(c.slug, c.name);
              const Icon = meta.icon;
              return (
                <li key={c.id}>
                  <Link
                    href={`/catalog?category=${c.slug}`}
                    prefetch={false}
                    className="group flex h-full items-center gap-3 rounded-[var(--radius-card)] border border-border bg-surface-1 p-3 transition-colors hover:border-primary"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] bg-primary-soft text-primary-ink transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-snug text-foreground group-hover:text-primary-ink">
                        {meta.label}
                      </span>
                      <span className="mt-0.5 hidden truncate text-xs text-muted-foreground sm:block">{meta.blurb}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Current offers */}
      {deals.length > 0 ? (
        <section className="border-y border-border bg-surface-2/60 py-12 sm:py-16" aria-labelledby="offers-title">
          <div className="container-page">
            <SectionHeader
              id="offers-title"
              title="Current offers"
              description="Live price cuts with a fixed end date — the saving is shown on every card."
              action={
                <SectionLink href="/catalog?deal=1&sort=discount">
                  See all offers <ArrowRight className="size-4" aria-hidden="true" />
                </SectionLink>
              }
            />
            <ScrollRail label="Current offers" className="mt-5" itemClassName="w-[78vw] max-w-[292px] sm:w-[292px]">
              {deals.map((p) => (
                <ProductCard key={p.id} product={p} className="h-full" />
              ))}
            </ScrollRail>
          </div>
        </section>
      ) : null}

      {/* Build Advisor band */}
      <section className="on-chrome relative overflow-hidden bg-[#071b14] text-board-fg" aria-labelledby="advisor-title">
        <BoardTraces className="pointer-events-none absolute inset-y-0 right-0 h-full w-[55%] text-copper opacity-30" />
        <div className="container-page relative grid gap-10 py-14 sm:py-16 lg:grid-cols-[1fr_1fr] lg:items-center lg:py-20">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] bg-chrome-accent px-2.5 py-1 text-xs font-bold text-[#1b1202]">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Build Advisor
            </span>
            <h2 id="advisor-title" className="mt-4 max-w-xl font-display text-4xl leading-[0.98] tracking-tight sm:text-5xl">
              Stop guessing. Build it right the first time.
            </h2>
            <p className="mt-4 max-w-xl text-[0.95rem] leading-relaxed text-board-muted">
              Tell the Build Advisor what the PC is for. The model turns your words into a budget and a brief you
              confirm — then deterministic code picks in-stock parts and RigCheck proves every fit.
            </p>
            <p lang="bn" className="mt-3 text-base text-board-fg">
              বাজেট দিন, ব্যবহার বলুন — বাকিটা আমরা মিলিয়ে দেব।
            </p>
            <Link
              href="/build-advisor"
              prefetch={false}
              className="mt-7 inline-flex h-12 items-center gap-2 rounded-[var(--radius-control)] bg-chrome-accent px-5 text-[0.95rem] font-bold text-[#1b1202] transition-[filter] hover:brightness-105"
            >
              Build my PC
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <ol className="grid gap-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-4 rounded-[var(--radius-card)] border border-board-line bg-white/[0.04] p-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-copper/60 font-mono text-sm font-bold text-copper">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-xl leading-none">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-board-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Popular products */}
      {tabs.some((t) => t.products.length > 0) ? (
        <section className="container-page py-12 sm:py-16" aria-labelledby="popular-title">
          <SectionHeader
            id="popular-title"
            title="Popular right now"
            description="What shoppers are picking across components, laptops and gear."
            action={
              <SectionLink href="/catalog?sort=rating">
                Browse the catalog <ArrowRight className="size-4" aria-hidden="true" />
              </SectionLink>
            }
          />
          <div className="mt-6">
            <ProductTabs tabs={tabs} />
          </div>
        </section>
      ) : null}

      {/* Department spotlights */}
      {gpus.length > 0 || laptops.length > 0 ? (
        <section className="container-page pb-12 sm:pb-16" aria-label="Department spotlights">
          <div className="grid gap-4 lg:grid-cols-2">
            {gpus.length > 0 ? (
              <SpotlightPanel
                title="Graphics cards that fit"
                copy="Compare VRAM, length and PSU headroom — then let RigCheck prove clearance before you buy."
                href="/catalog?category=graphics-card&sort=rating"
                cta="Shop graphics cards"
                products={gpus}
              />
            ) : null}
            {laptops.length > 0 ? (
              <SpotlightPanel
                title="Laptops for work & study"
                copy="Processor, memory, storage and display size laid out clearly — pick the spec you actually need."
                href="/catalog?category=laptop&sort=rating"
                cta="Shop laptops"
                products={laptops}
              />
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Promo banners (admin-managed) */}
      {promos.length > 0 ? (
        <section className="border-y border-border bg-surface-2/60 py-12 sm:py-16" aria-label="Store promotions">
          <div className="container-page grid gap-4 md:grid-cols-2">
            {promos.map((b) => (
              <Link
                key={b.id}
                href={b.cta_href ?? "/catalog"}
                prefetch={false}
                className={cn(
                  "group relative flex min-h-[190px] flex-col justify-between overflow-hidden rounded-[var(--radius-panel)] border p-6 transition-[filter,box-shadow]",
                  PROMO_THEME[b.theme] ?? PROMO_THEME.board,
                )}
              >
                {b.image_url ? (
                  <Image
                    src={b.image_url}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 50vw, 100vw"
                    className="pointer-events-none object-cover opacity-20"
                    unoptimized
                  />
                ) : null}
                <BoardTraces className="pointer-events-none absolute -right-10 -top-6 h-[130%] w-[60%] opacity-25" />
                <div className="relative max-w-md">
                  {b.badge ? (
                    <span className="inline-flex rounded-[var(--radius-chip)] bg-black/15 px-2 py-1 text-[11px] font-bold leading-none">
                      {b.badge}
                    </span>
                  ) : null}
                  <h3 className="mt-2.5 font-display text-3xl leading-[1.0] tracking-tight">{b.title}</h3>
                  {b.subtitle ? <p className="mt-2 text-sm leading-relaxed opacity-85">{b.subtitle}</p> : null}
                </div>
                <span className="relative mt-5 inline-flex items-center gap-1.5 text-sm font-bold underline-offset-4 group-hover:underline">
                  {b.cta_label ?? "Shop now"}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Brands */}
      {brands.length > 0 ? (
        <section className="container-page py-12 sm:py-16" aria-labelledby="brands-title">
          <SectionHeader id="brands-title" title="Shop by brand" description="The names shoppers in Bangladesh ask for most." />
          <ul className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {brands.map((b) => (
              <li key={b.brand}>
                <Link
                  href={`/catalog?brand=${encodeURIComponent(b.brand)}`}
                  prefetch={false}
                  className="group flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border bg-surface-1 px-3.5 py-3 transition-colors hover:border-primary"
                >
                  <span className="truncate font-display text-lg leading-none text-foreground group-hover:text-primary-ink">{b.brand}</span>
                  <span className="font-mono text-xs text-muted-foreground">{b.products_count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* FAQ + CTA */}
      <section className="container-page pb-14 pt-2 sm:pb-20" aria-labelledby="faq-title">
        <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
          <div>
            <h2 id="faq-title" className="font-display text-[1.9rem] leading-none sm:text-4xl">
              Before you buy
            </h2>
            <div className="mt-5 divide-y divide-border overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface-1">
              {FAQS.map((f) => (
                <details key={f.q} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-4 text-[0.95rem] font-semibold text-foreground hover:bg-accent/40 sm:px-5 [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="px-4 pb-4 text-sm leading-relaxed text-muted-foreground sm:px-5">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
          <aside className="on-chrome relative flex flex-col justify-between gap-6 overflow-hidden rounded-[var(--radius-panel)] bg-board p-6 text-board-fg">
            <BoardTraces className="pointer-events-none absolute -right-8 bottom-0 h-[85%] w-[75%] text-copper opacity-30" />
            <div className="relative">
              <span className="tag text-copper">Build Advisor</span>
              <h3 className="mt-2 font-display text-3xl leading-[1.0]">Have a budget in mind? Build it in a minute.</h3>
              <p className="mt-3 text-sm leading-relaxed text-board-muted">
                Describe the PC in Bangla or English. Confirm the brief, then let RigCheck pick parts that fit.
              </p>
            </div>
            <Link
              href="/build-advisor"
              prefetch={false}
              className="relative inline-flex h-11 w-fit items-center gap-2 rounded-[var(--radius-control)] bg-chrome-accent px-4 text-sm font-bold text-[#1b1202] hover:brightness-105"
            >
              Start a build
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </section>
    </main>
  );
}

function SpotlightPanel({
  title,
  copy,
  href,
  cta,
  products,
}: {
  title: string;
  copy: string;
  href: string;
  cta: string;
  products: ProductListItem[];
}) {
  return (
    <article className="flex flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface-1">
      <div className="flex items-start justify-between gap-4 p-5 pb-4">
        <div className="min-w-0">
          <h3 className="font-display text-2xl leading-none">{title}</h3>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{copy}</p>
        </div>
        <Link
          href={href}
          prefetch={false}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-border-strong bg-surface-1 px-3 text-xs font-semibold text-foreground hover:border-foreground hover:bg-accent"
        >
          {cta}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
      <ul className="mt-auto divide-y divide-border border-t border-border">
        {products.slice(0, 3).map((p) => (
          <li key={p.id}>
            <Link href={`/products/${p.slug}`} prefetch={false} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-accent/50">
              <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-media-stage">
                <ProductImage src={p.image_urls?.[0]} alt={p.name} sizes="56px" className="object-contain p-1.5" compact />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground">{p.name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{p.brand ?? p.category_name}</span>
              </span>
              <Price value={p.price} compareAt={p.compare_at_price} endsAt={p.deal_ends_at} size="sm" showCompare={false} className="shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
