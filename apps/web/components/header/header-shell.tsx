"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, BadgePercent, ChevronDown, ChevronRight, Cpu, LayoutGrid, Menu, Search, ShieldCheck } from "lucide-react";

import { AccountMenu } from "@/components/header/account-menu";
import { CartButton } from "@/components/header/cart-button";
import { MobileMenu } from "@/components/header/mobile-menu";
import { SearchBox } from "@/components/header/search-box";
import { SearchOverlay } from "@/components/header/search-overlay";
import { BoardTraces } from "@/components/board-traces";
import { ChipMark } from "@/components/chip-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Banner, SessionUser } from "@/lib/api";
import { buildNavGroups, type ResolvedNavGroup } from "@/lib/catalog";
import { cn } from "@/lib/utils";

interface HeaderShellProps {
  user: SessionUser | null;
  apiCategories: Array<{ slug: string; name: string }>;
  cartCount: number;
  topStrip: Banner | null;
}

export function HeaderShell({ user, apiCategories, cartCount, topStrip }: HeaderShellProps) {
  const pathname = usePathname();
  const { groups, all } = useMemo(() => buildNavGroups(apiCategories), [apiCategories]);

  const [openPanel, setOpenPanel] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [condensed, setCondensed] = useState(false);

  const navWrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFocusRef = useRef<string | null>(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closePanel = useCallback(
    (restoreFocus = false) => {
      clearCloseTimer();
      setOpenPanel((current) => {
        if (restoreFocus && current) triggerRefs.current[current]?.focus();
        return null;
      });
    },
    [clearCloseTimer],
  );

  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => setOpenPanel(null), 140);
  }, [clearCloseTimer]);

  // Condense on scroll and publish the sticky header height for anchor offsets.
  useEffect(() => {
    const onScroll = () => setCondensed(window.scrollY > 24);
    const frame = requestAnimationFrame(onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.headerCondensed = condensed ? "true" : "false";
  }, [condensed]);

  // Close open panels/drawers on browser back/forward navigation.
  useEffect(() => {
    const onPopState = () => {
      clearCloseTimer();
      setOpenPanel(null);
      setMobileOpen(false);
      setSearchOpen(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [clearCloseTimer]);

  // Outside pointerdown + Escape for the mega panel.
  useEffect(() => {
    if (!openPanel) return;
    function onPointerDown(e: PointerEvent) {
      if (navWrapRef.current && !navWrapRef.current.contains(e.target as Node)) {
        clearCloseTimer();
        setOpenPanel(null);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        clearCloseTimer();
        const current = openPanel;
        setOpenPanel(null);
        if (current) triggerRefs.current[current]?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openPanel, clearCloseTimer]);

  // Move focus into the panel when opened from the keyboard.
  useEffect(() => {
    if (openPanel && pendingFocusRef.current === openPanel) {
      pendingFocusRef.current = null;
      const first = panelRef.current?.querySelector<HTMLElement>("a[href], button:not([disabled])");
      first?.focus();
    }
  }, [openPanel]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  const openSearch = useCallback(() => {
    setMobileOpen(false);
    setOpenPanel(null);
    setSearchOpen(true);
  }, []);

  function triggerPointerEnter(id: string, e: React.PointerEvent<HTMLButtonElement>) {
    if (e.pointerType !== "mouse") return;
    clearCloseTimer();
    setOpenPanel(id);
  }

  function triggerClick(id: string, e: React.MouseEvent<HTMLButtonElement>) {
    clearCloseTimer();
    if (openPanel === id) {
      setOpenPanel(null);
      return;
    }
    if (e.detail === 0) pendingFocusRef.current = id;
    setOpenPanel(id);
  }

  function triggerKeyDown(id: string, e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      clearCloseTimer();
      pendingFocusRef.current = id;
      setOpenPanel(id);
    }
  }

  function onNavBlur(e: React.FocusEvent<HTMLDivElement>) {
    if (openPanel && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
      clearCloseTimer();
      setOpenPanel(null);
    }
  }

  const activeGroup: ResolvedNavGroup | undefined = groups.find((g) => g.id === openPanel);
  const isAll = openPanel === "all";
  const panelLabelledBy = openPanel ? `nav-trigger-${openPanel}` : undefined;

  const strip = topStrip;

  return (
    <>
      {/* Utility bar (scrolls away, not sticky) */}
      <div className="on-chrome bg-chrome-deep text-chrome-fg">
        <div className="container-page flex h-8 items-center justify-between gap-4 text-xs">
          <div className="flex min-w-0 items-center gap-3">
            {strip ? (
              <Link href={strip.cta_href ?? "/catalog?deal=1"} className="inline-flex min-w-0 items-center gap-2 hover:text-chrome-accent">
                {strip.badge ? (
                  <span className="shrink-0 rounded-[3px] bg-chrome-accent px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#1b1202]">
                    {strip.badge}
                  </span>
                ) : null}
                <span className="truncate">{strip.title}</span>
              </Link>
            ) : (
              <span className="truncate">Inside Dhaka ৳80 · Outside Dhaka ৳130 · Cash on Delivery available</span>
            )}
          </div>
          <nav aria-label="Store information" className="hidden shrink-0 items-center gap-5 text-chrome-muted sm:flex">
            <Link href="/orders" className="hover:text-chrome-fg">
              Track order
            </Link>
            <span className="hidden lg:inline">Delivery across Bangladesh</span>
          </nav>
        </div>
      </div>

      {/* Sticky header */}
      <header className="on-chrome sticky top-0 z-50 bg-chrome text-chrome-fg shadow-[0_1px_0_0_var(--chrome-line)]">
        <div className="container-page flex items-center gap-3 lg:gap-6">
          <div className={cn("flex flex-1 items-center gap-3 transition-[height] duration-200 lg:gap-6", condensed ? "h-14" : "h-16 lg:h-[72px]")}>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              aria-expanded={mobileOpen}
              className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-chrome-fg hover:bg-white/10 lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>

            <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="RigBd home">
              <ChipMark className={cn("shrink-0 transition-all duration-200", condensed ? "h-8 w-8" : "h-9 w-9 lg:h-10 lg:w-10")} />
              <span className="leading-none">
                <span className="block font-display text-[1.6rem] leading-none tracking-tight lg:text-[1.85rem]">RigBd</span>
                <span lang="bn" className="mt-0.5 hidden text-[11px] leading-none text-chrome-muted md:block">
                  টেক শপ ও পিসি বিল্ডার
                </span>
              </span>
            </Link>

            <div className="hidden min-w-0 flex-1 lg:block">
              <SearchBox categories={all.map((c) => ({ slug: c.slug, label: c.label }))} />
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
              <button
                type="button"
                onClick={openSearch}
                aria-label="Search products"
                className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] text-chrome-fg hover:bg-white/10 lg:hidden"
              >
                <Search className="size-5" aria-hidden="true" />
              </button>
              <AccountMenu key={pathname} user={user} />
              <div className="hidden sm:block">
                <ThemeToggle tone="chrome" />
              </div>
              <CartButton key={cartCount} initialCount={cartCount} />
            </div>
          </div>
        </div>

        {/* Mobile search launcher (collapses when condensed) */}
        <div className={cn("overflow-hidden transition-all duration-200 lg:hidden", condensed ? "max-h-0 opacity-0" : "max-h-14 opacity-100")}>
          <div className="container-page pb-2.5">
            <button
              type="button"
              onClick={openSearch}
              className="flex h-10 w-full items-center gap-2 rounded-[var(--radius-control)] bg-white/10 px-3 text-left text-sm text-chrome-muted ring-1 ring-chrome-line hover:bg-white/15"
            >
              <Search className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Search products, brands and departments…</span>
            </button>
          </div>
        </div>

        {/* Desktop category navigation */}
        <div
          ref={navWrapRef}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") scheduleClose();
          }}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") clearCloseTimer();
          }}
          onBlur={onNavBlur}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) {
              clearCloseTimer();
              setOpenPanel(null);
            }
          }}
          className="relative hidden border-t border-chrome-line bg-chrome-deep lg:block"
        >
          <div className="container-page flex h-11 items-center gap-0.5">
            <button
              ref={(el) => {
                triggerRefs.current.all = el;
              }}
              id="nav-trigger-all"
              type="button"
              aria-expanded={openPanel === "all"}
              aria-controls="mega-panel"
              onClick={(e) => triggerClick("all", e)}
              onPointerEnter={(e) => triggerPointerEnter("all", e)}
              onKeyDown={(e) => triggerKeyDown("all", e)}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] px-3 text-sm font-semibold transition-colors",
                openPanel === "all" ? "bg-white/12 text-chrome-fg" : "text-chrome-fg hover:bg-white/10",
              )}
            >
              <LayoutGrid className="size-4" aria-hidden="true" />
              All Categories
            </button>
            <span aria-hidden="true" className="mx-1.5 h-5 w-px bg-chrome-line" />
            {groups.map((g) => (
              <button
                key={g.id}
                ref={(el) => {
                  triggerRefs.current[g.id] = el;
                }}
                id={`nav-trigger-${g.id}`}
                type="button"
                aria-expanded={openPanel === g.id}
                aria-controls="mega-panel"
                onClick={(e) => triggerClick(g.id, e)}
                onPointerEnter={(e) => triggerPointerEnter(g.id, e)}
                onKeyDown={(e) => triggerKeyDown(g.id, e)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors",
                  openPanel === g.id ? "bg-white/12 text-chrome-fg" : "text-chrome-fg/90 hover:bg-white/10 hover:text-chrome-fg",
                )}
              >
                {g.label}
                <ChevronDown className={cn("size-3.5 text-chrome-muted transition-transform", openPanel === g.id && "rotate-180")} aria-hidden="true" />
              </button>
            ))}

            <div className="ml-auto flex items-center gap-1">
              <Link
                href="/catalog?deal=1&sort=discount"
                prefetch={false}
                className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] px-3 text-sm font-medium text-chrome-fg/90 hover:bg-white/10 hover:text-chrome-fg"
              >
                <BadgePercent className="size-4 text-chrome-accent" aria-hidden="true" />
                Offers
              </Link>
              <Link
                href="/pc-builder"
                prefetch={false}
                className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] border border-white/25 px-3 text-[13px] font-semibold text-chrome-fg hover:border-copper hover:text-copper"
              >
                <Cpu className="size-4 text-chrome-accent" aria-hidden="true" />
                PC Builder
              </Link>
              <Link
                href="/build-advisor"
                prefetch={false}
                className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] bg-chrome-accent px-3 text-[13px] font-bold text-[#1b1202] hover:brightness-105"
              >
                <ShieldCheck className="size-4" aria-hidden="true" />
                Build Advisor
              </Link>
            </div>
          </div>

          {openPanel ? (
            <div
              ref={panelRef}
              id="mega-panel"
              role="region"
              aria-labelledby={panelLabelledBy}
              className="absolute inset-x-0 top-full z-50 border-t-2 border-primary bg-popover text-foreground shadow-[0_22px_44px_-24px_rgb(3_15_11/0.55)]"
            >
              <div className="container-page grid gap-8 py-7 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="min-w-0">
                  {isAll ? (
                    <>
                      <p className="text-sm text-muted-foreground">Every department in the RigBd catalog.</p>
                      <div className="mt-5 grid gap-x-8 gap-y-6 md:grid-cols-2 xl:grid-cols-4">
                        {groups.map((g) => (
                          <div key={g.id}>
                            <p className="font-display text-lg leading-none text-foreground">{g.heading}</p>
                            <ul className="mt-3 flex flex-col gap-0.5">
                              {g.categories.map((c) => (
                                <li key={c.slug}>
                                  <CategoryRow slug={c.slug} label={c.label} blurb={c.blurb} icon={c.icon} compact />
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : activeGroup ? (
                    <>
                      <p className="font-display text-xl leading-none text-foreground">{activeGroup.heading}</p>
                      <p className="mt-1.5 text-sm text-muted-foreground">{activeGroup.blurb}</p>
                      <ul className={cn("mt-4 grid gap-1", activeGroup.categories.length > 4 ? "sm:grid-cols-2" : "max-w-md")}>
                        {activeGroup.categories.map((c) => (
                          <li key={c.slug}>
                            <CategoryRow slug={c.slug} label={c.label} blurb={c.blurb} icon={c.icon} />
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </div>

                <MegaRail
                  featured={
                    isAll || !activeGroup
                      ? {
                          label: "RigCheck builder",
                          title: "Build it once. Build it right.",
                          copy: "Describe your budget in Bangla or English — RigCheck proves every socket, watt and millimetre.",
                          href: "/build-advisor",
                          cta: "Open Build Advisor",
                        }
                      : {
                          label: activeGroup.heading,
                          ...activeGroup.featured,
                        }
                  }
                  shortcuts={
                    isAll || !activeGroup
                      ? [
                          { label: "Open PC Builder", href: "/pc-builder" },
                          { label: "Top-rated parts", href: "/catalog?sort=rating" },
                          { label: "New arrivals", href: "/catalog?sort=newest" },
                          { label: "On offer", href: "/catalog?deal=1&sort=discount" },
                          { label: "All products", href: "/catalog" },
                        ]
                      : activeGroup.shortcuts
                  }
                />
              </div>
            </div>
          ) : null}
        </div>
      </header>

      <MobileMenu
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        onOpenSearch={openSearch}
        groups={groups}
        user={user}
      />
      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        categories={all.map((c) => ({ slug: c.slug, label: c.label }))}
      />
    </>
  );
}

function CategoryRow({
  slug,
  label,
  blurb,
  icon: Icon,
  compact = false,
}: {
  slug: string;
  label: string;
  blurb: string;
  icon: ResolvedNavGroup["categories"][number]["icon"];
  compact?: boolean;
}) {
  return (
    <Link
      href={`/catalog?category=${slug}`}
      prefetch={false}
      className={cn(
        "group flex items-center gap-3 rounded-[var(--radius-control)] transition-colors hover:bg-accent",
        compact ? "px-1.5 py-1.5" : "px-2 py-2",
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] bg-primary-soft text-primary-ink">
        <Icon className="size-[18px]" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground group-hover:text-primary-ink">{label}</span>
        {!compact ? <span className="block truncate text-xs text-muted-foreground">{blurb}</span> : null}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
    </Link>
  );
}

function MegaRail({
  featured,
  shortcuts,
}: {
  featured: { label: string; title: string; copy: string; href: string; cta: string };
  shortcuts: Array<{ label: string; href: string }>;
}) {
  return (
    <aside className="flex min-w-0 flex-col gap-4">
      <div className="on-chrome relative overflow-hidden rounded-[var(--radius-card)] bg-board p-5 text-board-fg">
        <BoardTraces className="pointer-events-none absolute -right-14 top-0 h-full w-[85%] text-copper opacity-45" />
        <p className="tag relative text-copper">{featured.label}</p>
        <h3 className="relative mt-2 font-display text-2xl leading-[1.02]">{featured.title}</h3>
        <p className="relative mt-2 text-sm leading-relaxed text-board-muted">{featured.copy}</p>
        <Link
          href={featured.href}
          prefetch={false}
          className="relative mt-4 inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] bg-chrome-accent px-3.5 text-sm font-bold text-[#1b1202] hover:brightness-105"
        >
          {featured.cta}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="rounded-[var(--radius-card)] border border-border bg-surface-2/60 p-2">
        <p className="px-2 pb-1 pt-1.5 text-xs font-semibold text-muted-foreground">Popular shortcuts</p>
        <ul>
          {shortcuts.map((s) => (
            <li key={s.href + s.label}>
              <Link
                href={s.href}
                prefetch={false}
                className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] px-2 py-2 text-sm font-medium text-foreground hover:bg-accent"
              >
                {s.label}
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
