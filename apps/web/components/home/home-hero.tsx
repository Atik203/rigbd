"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";

import type { Banner } from "@/lib/api";
import { cn } from "@/lib/utils";

const FALLBACK_SLIDE: Banner = {
  id: "home-fallback-hero",
  placement: "home_hero",
  badge: "RigCheck inside",
  title: "Build it right the first time.",
  subtitle:
    "Tell us your budget in Bangla or English. RigCheck picks in-stock parts and proves socket, power, clearance and budget before you buy.",
  image_url: null,
  cta_label: "Open Build Advisor",
  cta_href: "/build-advisor",
  secondary_cta_label: "Browse the catalog",
  secondary_cta_href: "/catalog",
  theme: "board",
  sort_order: 0,
};

interface HeroSlide {
  banner: Banner;
  isFallback?: boolean;
}

export function HomeHero({
  banners,
  counts,
  visual,
}: {
  banners: Banner[];
  counts: { products: number; categories: number };
  visual: ReactNode;
}) {
  const slides: HeroSlide[] = banners.length > 0 ? banners.slice(0, 3).map((banner) => ({ banner })) : [{ banner: FALLBACK_SLIDE, isFallback: true }];
  const [index, setIndex] = useState(0);
  const safeIndex = Math.min(index, slides.length - 1);
  const slide = slides[safeIndex].banner;

  const theme = slide.theme === "copper" ? "copper" : slide.theme === "ink" ? "ink" : "board";
  const bandClass =
    theme === "copper"
      ? "bg-primary text-primary-foreground"
      : theme === "ink"
        ? "bg-[#071b14] text-board-fg"
        : "bg-board text-board-fg";
  const primaryBtn =
    theme === "copper"
      ? "bg-[#071b14] text-[#f3f6ef] hover:bg-[#0d2c21]"
      : "bg-chrome-accent text-[#1b1202] hover:brightness-105";
  const secondaryBtn =
    theme === "copper"
      ? "border-current/45 text-current hover:bg-black/10"
      : "border-board-muted/50 text-board-fg hover:border-copper hover:text-copper";
  const badgeClass =
    theme === "copper" ? "bg-black/20 text-current" : "bg-chrome-accent text-[#1b1202]";
  const mutedText = theme === "copper" ? "text-current/85" : "text-board-muted";

  return (
    <section className={cn("relative overflow-hidden", bandClass)} aria-roledescription="carousel" aria-label="Featured at RigBd">
      <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-50" aria-hidden="true" />
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          background:
            theme === "copper"
              ? "radial-gradient(70% 90% at 85% 10%, rgba(255,255,255,0.22), transparent 60%)"
              : "radial-gradient(60% 80% at 82% 18%, rgba(240,183,90,0.16), transparent 62%)",
        }}
      />

      <div className="container-page relative grid gap-10 pb-24 pt-10 sm:pt-12 lg:grid-cols-[1.04fr_0.96fr] lg:items-center lg:gap-12 lg:pb-28 lg:pt-14">
        <div key={slide.id} className="board-in min-w-0">
          {slide.badge ? (
            <span className={cn("inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] px-2.5 py-1 text-xs font-bold", badgeClass)}>
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {slide.badge}
            </span>
          ) : null}
          <h1 className="mt-4 font-display text-[clamp(2.6rem,5.2vw,4.55rem)] font-extrabold leading-[0.95] tracking-tight">
            {slide.title}
          </h1>
          {slide.subtitle ? (
            <p className="mt-5 max-w-xl text-[0.98rem] leading-relaxed opacity-90 sm:text-lg">{slide.subtitle}</p>
          ) : null}

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href={slide.cta_href ?? "/catalog"}
              prefetch={false}
              className={cn("inline-flex h-12 items-center gap-2 rounded-[var(--radius-control)] px-5 text-[0.95rem] font-bold transition-[background-color,filter] duration-150", primaryBtn)}
            >
              {slide.cta_label ?? "Shop now"}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            {slide.secondary_cta_label && slide.secondary_cta_href ? (
              <Link
                href={slide.secondary_cta_href}
                prefetch={false}
                className={cn("inline-flex h-12 items-center rounded-[var(--radius-control)] border px-5 text-[0.95rem] font-semibold transition-colors", secondaryBtn)}
              >
                {slide.secondary_cta_label}
              </Link>
            ) : null}
          </div>

          <p className={cn("mt-6 font-mono text-sm font-medium", mutedText)}>
            {counts.products > 0
              ? `${counts.products.toLocaleString("en-IN")} products · ${counts.categories} departments · 12 RigCheck checks per build`
              : "RigCheck-verified builds · 20 departments · 12 compatibility checks"}
          </p>
          <p lang="bn" className={cn("mt-1.5 text-sm", mutedText)}>
            বাজেট দিন, ব্যবহার বলুন — বাকিটা আমরা মিলিয়ে দেব।
          </p>

          {slides.length > 1 ? (
            <div className="mt-7 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIndex((safeIndex - 1 + slides.length) % slides.length)}
                aria-label="Previous featured slide"
                className={cn("grid size-10 place-items-center rounded-full border transition-colors", secondaryBtn)}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <span className="min-w-12 text-center font-mono text-sm font-semibold tabular" aria-live="polite">
                {safeIndex + 1} / {slides.length}
              </span>
              <button
                type="button"
                onClick={() => setIndex((safeIndex + 1) % slides.length)}
                aria-label="Next featured slide"
                className={cn("grid size-10 place-items-center rounded-full border transition-colors", secondaryBtn)}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>

        <div className="relative min-w-0">
          {slide.image_url ? (
            <div className="relative aspect-[5/4] w-full overflow-hidden rounded-[var(--radius-panel)] border border-board-line bg-media-stage">
              <Image src={slide.image_url} alt="" fill sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" unoptimized />
            </div>
          ) : (
            visual
          )}
        </div>
      </div>
    </section>
  );
}
