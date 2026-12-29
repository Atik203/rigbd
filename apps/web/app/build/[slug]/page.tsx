import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  GitBranch,
  Info,
  ShieldCheck,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";

import { AddBuildToCart } from "@/components/build/add-build-to-cart";
import { ProductImage } from "@/components/product-image";
import { buttonVariants } from "@/components/ui/button";
import { apiServer, type BuildView } from "@/lib/api";
import { SLOT_KEYS } from "@/lib/builder";
import { formatBDT } from "@/lib/format";
import { breadcrumbNode, graphJsonLd, jsonLdString, openGraphFor, twitterFor } from "@/lib/seo";
import { getNonce } from "@/lib/server/nonce";
import { cn } from "@/lib/utils";

const getBuild = cache(async (slug: string): Promise<BuildView | null> => {
  try {
    const jar = await cookies();
    const cookie = jar.toString();
    const data = await apiServer<{ build: BuildView }>(
      `/api/v1/builds/${encodeURIComponent(slug)}`,
      cookie ? { headers: { cookie } } : undefined,
    );
    return data.build;
  } catch {
    return null;
  }
});

function buildTitle(build: BuildView): string {
  return build.title?.trim() || "Custom PC build";
}

function sourceLabel(build: BuildView): string {
  if (build.source === "manual") return "Manual build";
  if (build.source === "guided") return "Guided build";
  return "AI Build Advisor";
}

function formatUseLabel(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  return value === "3d" ? "3D" : value.charAt(0).toUpperCase() + value.slice(1);
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const build = await getBuild(slug);
  if (!build) return { title: "Shared build not found", robots: { index: false, follow: false } };
  const title = buildTitle(build);
  const description = `${build.items.length} parts · ${formatBDT(build.total_price)} · RigCheck-verified custom PC build on RigBd.`;
  const path = `/build/${slug}`;
  const indexable = build.is_public;
  return {
    title,
    description,
    alternates: indexable ? { canonical: path } : undefined,
    robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: openGraphFor({ title: `${title} — RigBd`, description, path }),
    twitter: twitterFor({ title: `${title} — RigBd`, description }),
  };
}

const CHECK_ICON = { pass: CheckCircle2, fail: XCircle, pending: CircleDashed, info: Info } as const;
const CHECK_CLASS = { pass: "text-success", fail: "text-destructive", pending: "text-muted-foreground", info: "text-primary-ink" } as const;

export default async function PublicBuildPage({ params }: { params: Promise<{ slug: string }> }) {
  const nonce = await getNonce();
  const { slug } = await params;
  const build = await getBuild(slug);
  if (!build) notFound();
  const b = build;

  const order = new Map<string, number>(SLOT_KEYS.map((k, i) => [k, i]));
  const items = [...b.items].sort((a, c) => (order.get(a.category_slug) ?? 99) - (order.get(c.category_slug) ?? 99));
  const intent = (b.intent ?? {}) as { budgetBdt?: number | null; primaryUse?: string | null; notes?: string | null };
  const check = b.check;
  const total = Number(b.total_price) || 0;
  const budget = typeof intent.budgetBdt === "number" && intent.budgetBdt > 0 ? intent.budgetBdt : null;
  const overBudget = budget !== null && total > budget;
  const use = formatUseLabel(intent.primaryUse);
  const canOrder = Boolean(check?.ok);
  const blockedReason = !check
    ? "RigCheck is not available for this build right now."
    : check.summary.failed > 0
      ? (check.errors?.[0] ?? "A part in this build needs attention before checkout.")
      : check.missing.length > 0
        ? "This build is missing a required part."
        : null;
  const isPublic = b.is_public;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: jsonLdString(
            graphJsonLd([
              breadcrumbNode([
                { name: "Home", path: "/" },
                { name: "PC Builder", path: "/pc-builder" },
                { name: buildTitle(b), path: `/build/${b.public_slug ?? slug}` },
              ]),
            ]),
          ),
        }}
      />
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link href="/" className="hover:underline">
          Home
        </Link>{" "}
        <span aria-hidden="true">/</span>{" "}
        <Link href="/pc-builder" className="hover:underline">
          PC Builder
        </Link>{" "}
        <span aria-hidden="true">/</span> <span className="text-foreground">Shared build</span>
      </nav>

      <header className="mt-3 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary-ink">
              {b.source === "manual" ? <GitBranch className="size-3.5" aria-hidden="true" /> : <Sparkles className="size-3.5" aria-hidden="true" />}
              {sourceLabel(b)}
            </span>
            {check?.ok ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/50 bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success">
                <ShieldCheck className="size-3.5" aria-hidden="true" /> RigCheck passed
              </span>
            ) : check ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/50 bg-destructive/10 px-2.5 py-1 text-[11px] font-semibold text-destructive">
                <AlertTriangle className="size-3.5" aria-hidden="true" /> Needs attention
              </span>
            ) : null}
            <span className="text-xs text-muted-foreground">
              {isPublic ? "Public build" : "Private build — only you can see this page"} · {formatDate(b.created_at)}
            </span>
          </div>
          <h1 className="mt-2 break-words font-display text-4xl leading-[0.95] tracking-tight sm:text-5xl">{buildTitle(b)}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {items.length} part{items.length === 1 ? "" : "s"} · {formatBDT(total)}
            {use ? ` · tuned for ${use}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/pc-builder?remix=${b.public_slug ?? slug}`} prefetch={false} className={buttonVariants({ variant: "outline" })}>
            <GitBranch aria-hidden="true" /> Remix in PC Builder
          </Link>
          <Link href="/pc-builder" prefetch={false} className={buttonVariants({ variant: "ghost" })}>
            Build your own
          </Link>
        </div>
      </header>

      {b.warnings?.length ? (
        <div role="note" className="mt-5 rounded-[var(--radius)] border border-warning/50 bg-warning/10 px-4 py-3 text-sm">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" /> Build notes from the advisor
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-foreground/90">
            {b.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_350px] lg:items-start">
        {/* Build sheet */}
        <div className="flex min-w-0 flex-col gap-5">
          {b.prompt_text ? (
            <blockquote className="rounded-[var(--radius-card)] border border-border bg-card px-4 py-3 text-sm text-muted-foreground sm:px-5">
              <span className="tag mr-2 text-primary">Asked for</span>
              <span className="text-foreground">“{b.prompt_text}”</span>
            </blockquote>
          ) : null}

          <section aria-labelledby="sheet-heading" className="rounded-[var(--radius-card)] border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-4 sm:px-5">
              <div>
                <h2 id="sheet-heading" className="font-display text-2xl tracking-tight">
                  Build sheet
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">Every part below is in stock and verified together by RigCheck.</p>
              </div>
              <span className="tag rounded-full border border-border bg-surface-2 px-2.5 py-1 text-[11px] text-muted-foreground">
                {items.length} part{items.length === 1 ? "" : "s"}
              </span>
            </div>
            <ol className="divide-y divide-foreground/10 px-4 sm:px-5">
              {items.map((item) => (
                <li key={item.id} className="flex items-start gap-3 py-3.5 sm:gap-4">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-white sm:h-20 sm:w-20">
                    <ProductImage src={item.image_urls?.[0] ?? null} alt={item.product_name} sizes="80px" className="object-contain p-1.5" compact />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="tag text-muted-foreground">{item.category_name}</p>
                    <Link href={`/products/${item.product_slug}`} prefetch={false} className="mt-0.5 block text-sm font-semibold leading-snug hover:underline sm:text-[0.95rem]">
                      {item.product_name}
                    </Link>
                    {item.reason ? <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.reason}</p> : null}
                    <p className="tabular mt-1 font-mono text-sm font-bold sm:hidden">{formatBDT(item.price_snapshot)}</p>
                  </div>
                  <p className="tabular hidden shrink-0 font-mono text-sm font-bold sm:block sm:text-base">{formatBDT(item.price_snapshot)}</p>
                </li>
              ))}
            </ol>
            <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-2/50 px-4 py-3.5 sm:px-5">
              <span className="text-sm font-semibold">Total for {items.length} parts</span>
              <span className="tabular font-mono text-xl font-bold">{formatBDT(total)}</span>
            </div>
          </section>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Prices and stock are live from the RigBd catalog. Want to tweak a part?{" "}
            <Link href={`/pc-builder?remix=${b.public_slug ?? slug}`} className="font-semibold text-primary-ink underline underline-offset-4">
              Remix this build in the PC Builder
            </Link>{" "}
            or{" "}
            <Link href="/build-advisor" className="font-semibold text-primary-ink underline underline-offset-4">
              ask the AI advisor
            </Link>{" "}
            for a different budget.
          </p>
        </div>

        {/* Summary */}
        <aside aria-label="Build summary" className="flex flex-col gap-4 lg:sticky lg:top-24">
          <section className="rounded-[var(--radius-card)] border border-border-strong bg-card p-4 sm:p-5">
            <p className="tag text-muted-foreground">Build total</p>
            <p className="tabular mt-1 font-mono text-3xl font-bold leading-none">{formatBDT(total)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {items.length} part{items.length === 1 ? "" : "s"}
              {budget ? ` · budget ${formatBDT(budget)}` : ""}
            </p>

            {budget ? (
              <div className="mt-3">
                <div
                  className="h-2.5 w-full overflow-hidden rounded-full border border-foreground/15 bg-muted"
                  role="progressbar"
                  aria-label="Budget used"
                  aria-valuemin={0}
                  aria-valuemax={budget}
                  aria-valuenow={Math.min(total, budget)}
                >
                  <div
                    className={cn("h-full", overBudget ? "bg-destructive" : total / budget > 0.95 ? "bg-warning" : "bg-success")}
                    style={{ width: `${Math.min(100, (total / budget) * 100)}%` }}
                  />
                </div>
                <p className={cn("mt-1 text-[11px]", overBudget ? "font-medium text-destructive" : "text-muted-foreground")}>
                  {overBudget ? `${formatBDT(total - budget)} over the ${formatBDT(budget)} budget` : `${formatBDT(budget - total)} left in the ${formatBDT(budget)} budget`}
                </p>
              </div>
            ) : null}

            <dl className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-[var(--radius-control)] border border-border bg-background/60 px-3 py-2.5">
                <dt className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Zap className="size-3" aria-hidden="true" /> Estimated load
                </dt>
                <dd className="tabular mt-0.5 font-mono text-lg font-bold leading-none">
                  {check && check.estimatedWattage > 0 ? `${check.estimatedWattage} W` : "—"}
                </dd>
              </div>
              <div className="rounded-[var(--radius-control)] border border-border bg-background/60 px-3 py-2.5">
                <dt className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <ShieldCheck className="size-3" aria-hidden="true" /> PSU target
                </dt>
                <dd className="tabular mt-0.5 font-mono text-lg font-bold leading-none">
                  {check && check.recommendedPsuW > 0 ? `${check.recommendedPsuW} W` : "—"}
                </dd>
              </div>
            </dl>

            <AddBuildToCart
              buildId={b.id}
              buildSlug={b.public_slug ?? slug}
              ownerId={b.user_id ?? null}
              canOrder={canOrder}
              blockedReason={blockedReason}
              className="mt-4"
            />
            {intent.notes ? <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">Notes: {intent.notes}</p> : null}
          </section>

          {check ? (
            <section aria-labelledby="shared-rigcheck-heading" className="rounded-[var(--radius-card)] border border-border bg-card">
              <div className="border-b border-border px-4 py-3.5">
                <h2 id="shared-rigcheck-heading" className="flex items-center gap-2 font-display text-xl tracking-tight">
                  <ShieldCheck className="size-4 text-primary-ink" aria-hidden="true" /> RigCheck report
                </h2>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {check.summary.passed} passed
                  {check.summary.failed ? ` · ${check.summary.failed} failed` : ""}
                  {check.summary.pending ? ` · ${check.summary.pending} pending` : ""}
                  {check.summary.info ? ` · ${check.summary.info} info` : ""}
                </p>
              </div>
              <ul className="divide-y divide-foreground/10">
                {check.checks.map((item) => {
                  const Icon = CHECK_ICON[item.status];
                  return (
                    <li key={item.id} className={cn("flex items-start gap-2.5 px-4 py-2.5", item.status === "fail" && "bg-destructive/[0.045]")}>
                      <Icon className={cn("mt-0.5 size-4 shrink-0", CHECK_CLASS[item.status])} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold leading-snug">
                          <span className="tag mr-1.5 text-[10px] text-muted-foreground">{item.id}</span>
                          {item.title}
                        </p>
                        <p className={cn("mt-0.5 text-[11px] leading-relaxed", item.status === "fail" ? "font-medium text-destructive" : "text-muted-foreground")}>
                          {item.message}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
