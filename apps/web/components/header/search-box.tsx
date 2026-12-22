"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, Clock, Search, Tag, X } from "lucide-react";

import { ProductImage } from "@/components/product-image";
import { apiClient, type SearchSuggestions } from "@/lib/api";
import { categoryMeta } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface SearchCategoryOption {
  slug: string;
  label: string;
}

interface SearchBoxProps {
  categories: SearchCategoryOption[];
  variant?: "desktop" | "overlay";
  autoFocus?: boolean;
  onNavigate?: () => void;
}

type Option =
  | { kind: "category"; slug: string; name: string }
  | {
      kind: "product";
      slug: string;
      name: string;
      brand: string | null;
      categoryName: string;
      price: string;
      compareAt: string | null;
      image: string | null;
      stock: number;
    }
  | { kind: "brand"; brand: string; count: number }
  | { kind: "all"; label: string; query: string; scoped: boolean };

const RECENT_KEY = "rigbd:recent-searches";
const POPULAR = [
  { label: "Laptops", slug: "laptop" },
  { label: "Graphics cards", slug: "graphics-card" },
  { label: "Monitors", slug: "monitor" },
  { label: "Keyboards", slug: "keyboard" },
];

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecent(term: string): void {
  const value = term.trim();
  if (value.length < 2) return;
  try {
    const next = [value, ...readRecent().filter((r) => r.toLowerCase() !== value.toLowerCase())].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // storage unavailable — recent searches are optional
  }
}

export function SearchBox({ categories, variant = "desktop", autoFocus = false, onNavigate }: SearchBoxProps) {
  const router = useRouter();
  const baseId = useId().replaceAll(":", "");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [q, setQ] = useState("");
  const [scope, setScope] = useState("");
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ term: string; data: SearchSuggestions } | null>(null);
  const [failure, setFailure] = useState<{ term: string; message: string } | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [retryKey, setRetryKey] = useState(0);

  // Close on outside pointerdown.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Debounced suggestions when the query has 2+ characters. Loading/error are
  // derived from which term the latest result/failure belongs to.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await apiClient<SearchSuggestions>(`/api/v1/search/suggest?q=${encodeURIComponent(term)}`, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResult({ term, data });
          setActiveIndex(-1);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setFailure({ term, message: err instanceof Error ? err.message : "Search is unavailable right now." });
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, retryKey]);

  const queryText = q.trim();
  const suggestions = result && result.term === queryText ? result.data : null;
  const error = failure && failure.term === queryText ? failure.message : null;
  const loading = queryText.length >= 2 && !suggestions && !error;

  const scopedProducts = useMemo(() => {
    if (!suggestions) return [];
    return scope ? suggestions.products.filter((p) => p.category_slug === scope) : suggestions.products;
  }, [suggestions, scope]);

  const scopeLabel = scope ? categories.find((c) => c.slug === scope)?.label ?? scope : "All departments";

  const options = useMemo<Option[]>(() => {
    const term = q.trim();
    if (!suggestions || term.length < 2) return [];
    const list: Option[] = [];
    if (!scope) {
      suggestions.categories.forEach((c) => list.push({ kind: "category", slug: c.slug, name: c.name }));
    }
    scopedProducts.forEach((p) =>
      list.push({
        kind: "product",
        slug: p.slug,
        name: p.name,
        brand: p.brand,
        categoryName: p.category_name,
        price: p.price,
        compareAt: p.compare_at_price,
        image: p.image_urls?.[0] ?? null,
        stock: p.stock,
      }),
    );
    if (!scope) {
      suggestions.brands.forEach((b) => list.push({ kind: "brand", brand: b.brand, count: b.products_count }));
    }
    const hasAnyElsewhere =
      suggestions.products.length > 0 || suggestions.categories.length > 0 || suggestions.brands.length > 0;
    if (scope && scopedProducts.length === 0 && hasAnyElsewhere) {
      list.push({
        kind: "all",
        label: `Search all departments for “${term}”`,
        query: term,
        scoped: false,
      });
    } else {
      list.push({
        kind: "all",
        label: scope ? `See all results for “${term}” in ${scopeLabel}` : `See all results for “${term}”`,
        query: term,
        scoped: Boolean(scope),
      });
    }
    return list;
  }, [suggestions, scopedProducts, q, scope, scopeLabel]);

  function finishNavigate() {
    setOpen(false);
    setActiveIndex(-1);
    onNavigate?.();
  }

  function go(href: string, saveTerm?: string) {
    if (saveTerm) saveRecent(saveTerm);
    finishNavigate();
    router.push(href);
  }

  function choose(option: Option) {
    if (option.kind === "category") {
      go(`/catalog?category=${encodeURIComponent(option.slug)}`);
    } else if (option.kind === "product") {
      go(`/products/${option.slug}`, q.trim());
    } else if (option.kind === "brand") {
      go(`/catalog?brand=${encodeURIComponent(option.brand)}`, q.trim());
    } else {
      const params = new URLSearchParams({ q: option.query });
      if (option.scoped && scope) params.set("category", scope);
      go(`/catalog?${params.toString()}`, option.query);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (open && activeIndex >= 0 && options[activeIndex]) {
      choose(options[activeIndex]);
      return;
    }
    const term = q.trim();
    if (!term) {
      if (scope) go(`/catalog?category=${encodeURIComponent(scope)}`);
      else inputRef.current?.focus();
      return;
    }
    const params = new URLSearchParams({ q: term });
    if (scope) params.set("category", scope);
    go(`/catalog?${params.toString()}`, term);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      if (!open) setOpen(true);
      if (options.length > 0) {
        e.preventDefault();
        setActiveIndex((i) => (i < options.length - 1 ? i + 1 : 0));
      }
    } else if (e.key === "ArrowUp") {
      if (options.length > 0) {
        e.preventDefault();
        setActiveIndex((i) => (i <= 0 ? options.length - 1 : i - 1));
      }
    } else if (e.key === "Enter") {
      if (open && activeIndex >= 0 && options[activeIndex]) {
        e.preventDefault();
        choose(options[activeIndex]);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        setActiveIndex(-1);
      } else if (variant === "overlay") {
        e.stopPropagation();
        onNavigate?.();
      }
    }
  }

  function clearRecent() {
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
      // ignore
    }
    setRecent([]);
  }

  const term = q.trim();
  const listboxId = `${baseId}-listbox`;
  const optionId = (i: number) => `${baseId}-opt-${i}`;
  const showDropdown = open;

  return (
    <div ref={wrapperRef} className="relative w-full">
      <form
        role="search"
        onSubmit={handleSubmit}
        className={cn(
          "flex h-11 w-full items-center rounded-[var(--radius-control)] bg-white text-foreground ring-1 ring-black/10 focus-within:ring-2 focus-within:ring-chrome-accent",
          variant === "overlay" && "h-12",
        )}
      >
        <label htmlFor={`${baseId}-scope`} className="sr-only">
          Search in department
        </label>
        <select
          id={`${baseId}-scope`}
          value={scope}
          onChange={(e) => {
            setScope(e.target.value);
            setActiveIndex(-1);
          }}
          className="h-full w-[158px] shrink-0 rounded-l-[var(--radius-control)] border-0 bg-[#eef2ec] py-0 pl-3 pr-7 text-xs font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        >
          <option value="">All departments</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          aria-label="Search products"
          autoComplete="off"
          autoFocus={autoFocus}
          spellCheck={false}
          enterKeyHint="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
            setFailure(null);
          }}
          onFocus={() => {
            setOpen(true);
            if (q.trim().length === 0) setRecent(readRecent());
          }}
          onKeyDown={onKeyDown}
          placeholder="Search products, brands and departments…"
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground outline-none placeholder:text-[#5f7468] focus-visible:shadow-[inset_0_-2px_0_0_var(--primary)] [&::-webkit-search-cancel-button]:hidden"
        />
        {q ? (
          <button
            type="button"
            onClick={() => {
              setQ("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="mr-0.5 grid size-8 shrink-0 place-items-center rounded-[var(--radius-control)] text-[#4c6358] hover:bg-black/5"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="submit"
          aria-label="Search"
          className="mr-1 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-[var(--primary-hover)] max-[420px]:px-2.5"
        >
          <Search className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Search</span>
        </button>
      </form>

      {showDropdown ? (
        <div className="absolute inset-x-0 top-[calc(100%+8px)] z-50 max-h-[min(70vh,460px)] overflow-y-auto rounded-[var(--radius-card)] border border-border-strong bg-popover text-foreground shadow-[0_18px_40px_-22px_rgb(3_15_11/0.55)] scrollbar-thin">
          {term.length === 0 ? (
            <div className="p-3">
              {recent.length > 0 ? (
                <div>
                  <div className="flex items-center justify-between px-1 pb-1.5">
                    <span className="text-xs font-semibold text-muted-foreground">Recent searches</span>
                    <button type="button" onClick={clearRecent} className="text-xs font-medium text-primary-ink hover:underline">
                      Clear
                    </button>
                  </div>
                  <ul className="flex flex-col">
                    {recent.map((r) => (
                      <li key={r}>
                        <button
                          type="button"
                          onClick={() => {
                            setQ(r);
                            inputRef.current?.focus();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-2 text-left text-sm hover:bg-accent"
                        >
                          <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          <span className="truncate">{r}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className={cn(recent.length > 0 && "mt-3 border-t border-border pt-3")}>
                <p className="px-1 pb-1.5 text-xs font-semibold text-muted-foreground">Popular departments</p>
                <div className="flex flex-wrap gap-1.5 px-1">
                  {categories.length > 0
                    ? POPULAR.filter((p) => categories.some((c) => c.slug === p.slug)).map((p) => (
                        <button
                          key={p.slug}
                          type="button"
                          onClick={() => go(`/catalog?category=${p.slug}`)}
                          className="rounded-[var(--radius-chip)] border border-border bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-foreground hover:border-primary hover:text-primary-ink"
                        >
                          {p.label}
                        </button>
                      ))
                    : null}
                </div>
              </div>
            </div>
          ) : term.length === 1 ? (
            <p className="px-4 py-4 text-sm text-muted-foreground">Type one more character to search…</p>
          ) : loading ? (
            <div className="p-2" aria-live="polite">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex animate-pulse items-center gap-3 px-2 py-2">
                  <div className="size-10 shrink-0 rounded-[4px] bg-surface-2" />
                  <div className="flex-1">
                    <div className="h-3 w-2/3 rounded bg-surface-2" />
                    <div className="mt-1.5 h-2.5 w-1/3 rounded bg-surface-2" />
                  </div>
                </div>
              ))}
              <span className="sr-only">Searching…</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-start gap-2 px-4 py-4 text-sm">
              <p className="text-destructive">{error}</p>
              <button
                type="button"
                onClick={() => {
                  setFailure(null);
                  setRetryKey((k) => k + 1);
                }}
                className="text-sm font-semibold text-primary-ink underline underline-offset-4"
              >
                Try again
              </button>
            </div>
          ) : (
            <div role="listbox" id={listboxId} aria-label="Search suggestions" className="py-1.5">
              {options.map((option, i) => {
                const active = i === activeIndex;
                const common = cn(
                  "flex w-full items-center gap-3 px-3 py-2 text-left outline-none transition-colors",
                  active ? "bg-accent" : "hover:bg-accent/70",
                );
                if (option.kind === "all") {
                  return (
                    <button
                      key="all"
                      type="button"
                      role="option"
                      id={optionId(i)}
                      aria-selected={active}
                      tabIndex={-1}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(i)}
                      onClick={() => choose(option)}
                      className={cn(common, "mt-1.5 border-t border-border pt-3 text-sm font-semibold text-primary-ink")}
                    >
                      <Search className="size-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                    </button>
                  );
                }
                if (option.kind === "category") {
                  const Icon = categoryMeta(option.slug, option.name).icon;
                  return (
                    <button
                      key={`cat-${option.slug}`}
                      type="button"
                      role="option"
                      id={optionId(i)}
                      aria-selected={active}
                      tabIndex={-1}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(i)}
                      onClick={() => choose(option)}
                      className={common}
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-[4px] bg-primary-soft text-primary-ink">
                        <Icon className="size-[18px]" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{option.name}</span>
                        <span className="block text-xs text-muted-foreground">Department</span>
                      </span>
                    </button>
                  );
                }
                if (option.kind === "brand") {
                  return (
                    <button
                      key={`brand-${option.brand}`}
                      type="button"
                      role="option"
                      id={optionId(i)}
                      aria-selected={active}
                      tabIndex={-1}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(i)}
                      onClick={() => choose(option)}
                      className={common}
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-[4px] bg-surface-2 text-muted-foreground">
                        <Tag className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{option.brand}</span>
                        <span className="block text-xs text-muted-foreground">
                          Brand · {option.count} product{option.count === 1 ? "" : "s"}
                        </span>
                      </span>
                    </button>
                  );
                }
                return (
                  <button
                    key={`product-${option.slug}`}
                    type="button"
                    role="option"
                    id={optionId(i)}
                    aria-selected={active}
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(i)}
                    onClick={() => choose(option)}
                    className={common}
                  >
                    <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-[4px] border border-border bg-media-stage">
                      <ProductImage src={option.image} alt={option.name} sizes="40px" compact />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 text-sm font-medium text-foreground">{option.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {option.brand ? `${option.brand} · ` : ""}
                        {option.categoryName}
                        {option.stock <= 0 ? " · Out of stock" : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="price block text-sm text-foreground">{formatBDT(option.price)}</span>
                      {option.compareAt && Number(option.compareAt) > Number(option.price) ? (
                        <span className="price block text-[11px] font-semibold text-muted-foreground line-through">
                          {formatBDT(option.compareAt)}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
              {suggestions && scopedProducts.length === 0 && (!scope ? suggestions.categories.length === 0 && suggestions.brands.length === 0 : true) ? (
                <p className="px-4 pb-1 pt-2 text-xs text-muted-foreground">
                  {scope ? `No products match “${term}” in ${scopeLabel}.` : `No products match “${term}”. Try a brand or a shorter word.`}
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
