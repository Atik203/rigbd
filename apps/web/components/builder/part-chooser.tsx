"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";

import { ProductImage } from "@/components/product-image";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import {
  prettySpecKey,
  prettySpecValue,
  SLOT_META,
  type ChooserField,
  type ChooserItem,
  type ChooserResponse,
  type PartsSelection,
  type SlotKey,
} from "@/lib/builder";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;
type SortKey = "recommended" | "price-asc" | "price-desc" | "rating" | "newest";

const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: "recommended", label: "Recommended" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "rating", label: "Top rated" },
  { value: "newest", label: "Newest" },
];

interface PartChooserProps {
  category: SlotKey;
  selected: PartsSelection;
  requireGpu: boolean;
  hasCurrent: boolean;
  /** "replace" swaps the part at slotIndex; "add" appends another RAM kit / storage drive. */
  mode?: "replace" | "add";
  slotIndex?: number;
  onClose: () => void;
  onSelect: (category: SlotKey, item: ChooserItem) => void;
}

export function PartChooser({
  category,
  selected,
  requireGpu,
  hasCurrent,
  mode = "replace",
  slotIndex = 0,
  onClose,
  onSelect,
}: PartChooserProps) {
  const meta = SLOT_META[category];
  const adding = mode === "add";
  const titleId = `chooser-title-${category}`;

  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [sort, setSort] = useState<SortKey>("recommended");
  const [compatibleOnly, setCompatibleOnly] = useState(true);
  const [inStock, setInStock] = useState(true);
  const [brand, setBrand] = useState("");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [toggles, setToggles] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ChooserResponse | null>(null);
  const [dataKey, setDataKey] = useState("");
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(null);
  const [retry, setRetry] = useState(0);

  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listTopRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Modal behaviour: scroll lock, Escape to close, focus trap and focus restore.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 30);

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const nodes = dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
      );
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      previous?.focus?.();
    };
  }, []);

  // Debounce search text.
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(t);
  }, [q]);

  const selectedKey = Object.entries(selected)
    .filter(([, id]) => Boolean(id))
    .map(([k, id]) => `${k}:${id}`)
    .join(",");
  const filtersKey = JSON.stringify({ fieldValues, toggles });
  const requestKey = `${category}|${mode}|${slotIndex}|${selectedKey}|${requireGpu ? 1 : 0}|${debouncedQ}|${sort}|${page}|${compatibleOnly ? 1 : 0}|${inStock ? 1 : 0}|${brand}|${filtersKey}|${retry}`;
  const error = errorState?.key === requestKey ? errorState.message : null;
  const loading = dataKey !== requestKey && error === null;

  useEffect(() => {
    let cancelled = false;
    const seq = ++seqRef.current;
    const filters: Record<string, string | boolean> = {};
    for (const [key, value] of Object.entries(fieldValues)) if (value !== "") filters[key] = value;
    for (const [key, value] of Object.entries(toggles)) if (value) filters[key] = true;
    const body = {
      category,
      selected,
      requireGpu,
      mode,
      slotIndex,
      q: debouncedQ,
      sort,
      page,
      pageSize: PAGE_SIZE,
      compatibleOnly,
      inStock,
      brand: brand || undefined,
      filters,
    };
    apiClient<ChooserResponse>("/api/v1/builds/parts", { method: "POST", body: JSON.stringify(body) })
      .then((res) => {
        if (cancelled || seq !== seqRef.current) return;
        setData(res);
        setDataKey(requestKey);
        setErrorState(null);
      })
      .catch((err: unknown) => {
        if (cancelled || seq !== seqRef.current) return;
        setErrorState({ key: requestKey, message: err instanceof Error ? err.message : "Could not load parts" });
      });
    return () => {
      cancelled = true;
    };
    // requestKey encodes every input (including selected IDs and filters), so the effect
    // re-runs with fresh closure values whenever any filter changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  function clearFilters() {
    setQ("");
    setDebouncedQ("");
    setBrand("");
    setFieldValues({});
    setToggles({});
    setPage(1);
  }

  function resetAll() {
    clearFilters();
    setSort("recommended");
    setInStock(true);
    setCompatibleOnly(true);
  }

  function goToPage(next: number) {
    setPage(next);
    listTopRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  const fields: ChooserField[] = data?.fields ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const hasActiveFilters =
    q.trim() !== "" || brand !== "" || Object.values(fieldValues).some((v) => v !== "") || Object.values(toggles).some(Boolean);
  const rangeStart = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const rangeEnd = data ? Math.min(data.total, data.page * data.pageSize) : 0;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[var(--radius-card)] border border-border-strong bg-surface-1 text-foreground shadow-2xl sm:max-h-[90vh] sm:rounded-[var(--radius-card)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border bg-surface-2/60 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <p className="tag text-primary">{adding ? "Add another part" : "Choose a part"}</p>
            <h2 id={titleId} className="mt-0.5 font-display text-2xl leading-tight tracking-tight sm:text-3xl">
              {adding ? (category === "ram" ? "Additional memory kit" : "Additional storage drive") : meta.label}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              {compatibleOnly
                ? `Showing ${meta.short} options that fit ${adding ? "alongside" : "with"} your current parts — checked by RigCheck.`
                : "Showing all parts. Incompatible parts are marked and cannot be added."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close part chooser"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface-1 text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body: controls + results */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div ref={listTopRef} className="scroll-mt-2 border-b border-border bg-background/60 px-4 py-3.5 sm:px-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Search {meta.short}s
                <span className="relative block">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <input
                    ref={searchRef}
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={`Search by name or brand…`}
                    className="field h-10 text-sm normal-case tracking-normal"
                    style={{ paddingLeft: "2.25rem" }}
                    autoComplete="off"
                  />
                </span>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:w-48">
                Sort
                <select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as SortKey);
                    setPage(1);
                  }}
                  className="field h-10 text-sm normal-case tracking-normal"
                >
                  {SORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              {(data?.brands.length ?? 0) > 1 ? (
                <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:w-40">
                  Brand
                  <select
                    value={brand}
                    onChange={(e) => {
                      setBrand(e.target.value);
                      setPage(1);
                    }}
                    className="field h-10 text-sm normal-case tracking-normal"
                  >
                    <option value="">All brands</option>
                    {(data?.brands ?? []).map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>

            {fields.length ? (
              <div className="mt-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <SlidersHorizontal className="size-3.5" aria-hidden="true" /> Filters
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2.5">
                  {fields.map((field) => {
                    if (field.kind === "toggle") {
                      return (
                        <label
                          key={field.key}
                          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface-1 px-3 text-xs font-medium"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(toggles[field.key])}
                            onChange={(e) => {
                              setToggles((prev) => ({ ...prev, [field.key]: e.target.checked }));
                              setPage(1);
                            }}
                            className="size-4 accent-[var(--primary)]"
                          />
                          {field.label}
                        </label>
                      );
                    }
                    if (field.kind === "select" || field.kind === "contains") {
                      return (
                        <label key={field.key} className="flex min-w-[128px] flex-1 flex-col gap-1 text-[11px] font-medium text-muted-foreground sm:max-w-[190px]">
                          {field.label}
                          <select
                            value={fieldValues[field.key] ?? ""}
                            onChange={(e) => {
                              setFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }));
                              setPage(1);
                            }}
                            className="field h-9 text-xs"
                          >
                            <option value="">Any</option>
                            {(field.options ?? []).map((opt) => (
                              <option key={opt} value={opt}>
                                {prettySpecValue(opt)}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    }
                    return (
                      <label key={field.key} className="flex w-[124px] flex-col gap-1 text-[11px] font-medium text-muted-foreground">
                        {field.label}
                        {field.unit ? <span className="sr-only"> in {field.unit}</span> : null}
                        <span className="relative block">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={fieldValues[field.key] ?? ""}
                            onChange={(e) => {
                              setFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }));
                              setPage(1);
                            }}
                            placeholder="Any"
                            className="field h-9 text-xs"
                            style={field.unit ? { paddingRight: "2.1rem" } : undefined}
                          />
                          {field.unit ? (
                            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-muted-foreground">
                              {field.unit}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })}
                  <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface-1 px-3 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={compatibleOnly}
                      onChange={(e) => {
                        setCompatibleOnly(e.target.checked);
                        setPage(1);
                      }}
                      className="size-4 accent-[var(--primary)]"
                    />
                    Compatible only
                  </label>
                  <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface-1 px-3 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={inStock}
                      onChange={(e) => {
                        setInStock(e.target.checked);
                        setPage(1);
                      }}
                      className="size-4 accent-[var(--primary)]"
                    />
                    In stock only
                  </label>
                </div>
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <p aria-live="polite">
                {loading && data ? (
                  <span className="inline-flex items-center gap-1.5">
                    <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> Updating…
                  </span>
                ) : data ? (
                  data.total > 0 ? (
                    <>
                      Showing <span className="font-semibold text-foreground">{rangeStart}–{rangeEnd}</span> of{" "}
                      <span className="font-semibold text-foreground">{data.total}</span> {compatibleOnly ? "compatible " : ""}
                      {meta.short}s
                      {data.total > data.pageSize ? ` · page ${data.page} of ${totalPages}` : ""}
                    </>
                  ) : (
                    "No matching parts"
                  )
                ) : null}
              </p>
              {hasActiveFilters ? (
                <button type="button" onClick={clearFilters} className="font-medium text-primary-ink underline underline-offset-4 hover:text-foreground">
                  Clear search &amp; filters
                </button>
              ) : null}
            </div>
          </div>

          <div className="px-4 py-4 sm:px-5" aria-busy={loading}>
            {error ? (
              <div role="alert" className="rounded-[var(--radius)] border border-destructive/50 bg-destructive/10 px-4 py-5 text-sm text-destructive">
                <p className="font-semibold">Could not load parts</p>
                <p className="mt-1">{error}</p>
                <Button size="sm" variant="outline" className="mt-3" onClick={() => setRetry((n) => n + 1)}>
                  <RefreshCw aria-hidden="true" /> Try again
                </Button>
              </div>
            ) : loading && !data ? (
              <ul className="flex flex-col gap-3" aria-label="Loading parts">
                {Array.from({ length: 4 }).map((_, i) => (
                  <li key={i} className="flex animate-pulse items-start gap-3 rounded-[var(--radius)] border border-border p-3 sm:p-4">
                    <div className="h-16 w-16 shrink-0 rounded-[var(--radius-control)] bg-muted sm:h-20 sm:w-20" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="h-3 w-24 rounded bg-muted" />
                      <div className="h-4 w-3/4 rounded bg-muted" />
                      <div className="h-3 w-1/2 rounded bg-muted" />
                    </div>
                    <div className="h-8 w-20 shrink-0 rounded bg-muted" />
                  </li>
                ))}
              </ul>
            ) : data && data.items.length === 0 ? (
              <div className="rounded-[var(--radius)] border border-dashed border-border-strong bg-background/50 px-5 py-10 text-center">
                <p className="font-display text-2xl tracking-tight">No {meta.short}s to show</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                  {compatibleOnly
                    ? hasActiveFilters
                      ? "No compatible parts match your search and filters. Clear them, or show incompatible parts to see what is blocking."
                      : "No in-stock parts in this category are compatible with your current selection. Look for conflicts in RigCheck, or show incompatible parts to see why."
                    : "Nothing matches these filters. Try clearing the search or filters."}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {compatibleOnly ? (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setCompatibleOnly(false);
                        setPage(1);
                      }}
                    >
                      Show incompatible parts
                    </Button>
                  ) : null}
                  {hasActiveFilters || !inStock ? (
                    <Button variant="ghost" onClick={resetAll}>
                      Reset all filters
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : data ? (
              <ul className={cn("flex flex-col gap-3 transition-opacity", loading && "opacity-60")}>
                {data.items.map((item) => (
                  <ChooserRow key={item.id} category={category} item={item} hasCurrent={adding ? false : hasCurrent} onSelect={onSelect} />
                ))}
              </ul>
            ) : null}

            {data && data.total > data.pageSize ? (
              <div className="mt-4 flex items-center justify-between gap-3">
                <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => goToPage(page - 1)}>
                  <ChevronLeft aria-hidden="true" /> Previous
                </Button>
                <span className="text-xs text-muted-foreground">
                  Page {data.page} of {totalPages}
                </span>
                <Button size="sm" variant="outline" disabled={page >= totalPages || loading} onClick={() => goToPage(page + 1)}>
                  Next <ChevronRight aria-hidden="true" />
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-border bg-surface-2/60 px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
          <span>Compatibility is checked on the server by RigCheck against your current selection.</span>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 font-semibold text-foreground underline underline-offset-4 hover:text-primary-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function ChooserRow({
  category,
  item,
  hasCurrent,
  onSelect,
}: {
  category: SlotKey;
  item: ChooserItem;
  hasCurrent: boolean;
  onSelect: (category: SlotKey, item: ChooserItem) => void;
}) {
  const specEntries = Object.entries(item.specs)
    .filter(([, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0))
    .slice(0, 10);
  const disabled = !item.compatible || item.selected;
  return (
    <li
      className={cn(
        "rounded-[var(--radius)] border p-3 sm:p-4",
        item.compatible ? "border-border bg-surface-1" : "border-destructive/30 bg-destructive/[0.035]",
      )}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <Link
          href={`/products/${item.slug}`}
          target="_blank"
          rel="noreferrer"
          tabIndex={-1}
          aria-hidden="true"
          className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-white sm:h-20 sm:w-20"
        >
          <ProductImage src={item.imageUrls[0] ?? null} alt={item.name} sizes="80px" className="object-contain p-1.5" compact />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
            {item.brand ? <span className="font-semibold uppercase tracking-wide text-muted-foreground">{item.brand}</span> : null}
            {item.compatible ? (
              <span className="inline-flex items-center gap-1 font-semibold text-success">
                <ShieldCheck className="size-3.5" aria-hidden="true" /> Fits your build
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-destructive">
                <ShieldAlert className="size-3.5" aria-hidden="true" /> Not compatible
              </span>
            )}
            {item.selected ? (
              <span className="rounded-full border border-primary/40 bg-primary/10 px-1.5 py-0.5 font-semibold text-primary-ink">Currently selected</span>
            ) : null}
          </div>

          <Link
            href={`/products/${item.slug}`}
            target="_blank"
            rel="noreferrer"
            className="mt-0.5 block text-sm font-semibold leading-snug hover:underline sm:text-[0.95rem]"
          >
            {item.name}
          </Link>
          <p className="mt-0.5 text-xs text-muted-foreground">{item.reason}</p>

          {!item.compatible && item.reasons.length ? (
            <ul className="mt-1.5 space-y-0.5 text-xs font-medium text-destructive">
              {item.reasons.map((reason) => (
                <li key={reason}>• {reason}</li>
              ))}
            </ul>
          ) : null}

          <details className="group mt-1.5 text-xs text-muted-foreground">
            <summary className="cursor-pointer select-none font-semibold text-primary-ink hover:underline">Why it fits</summary>
            <div className="mt-1.5 rounded-[var(--radius-control)] border border-border bg-background p-2.5">
              <p className={item.compatible ? "font-medium text-success" : "font-medium text-destructive"}>
                {item.compatible
                  ? "No conflicts with your selected parts."
                  : "Conflicts with your selected parts — fix the notes above or pick another part."}
              </p>
              {specEntries.length ? (
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-3">
                  {specEntries.map(([key, value]) => (
                    <div key={key} className="min-w-0">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{prettySpecKey(key)}</dt>
                      <dd className="truncate text-xs font-medium text-foreground" title={prettySpecValue(value)}>
                        {prettySpecValue(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          </details>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1 text-right">
          <p className="tabular font-mono text-sm font-bold sm:text-base">{formatBDT(item.price)}</p>
          {item.compareAtPrice ? (
            <p className="tabular font-mono text-[11px] text-muted-foreground line-through">{formatBDT(item.compareAtPrice)}</p>
          ) : null}
          <p className="text-[11px] text-muted-foreground">
            {item.stock > 0 ? (item.stock <= 5 ? `Only ${item.stock} left` : `${item.stock} in stock`) : "Out of stock"}
          </p>
          <Button
            size="sm"
            variant={item.compatible && !item.selected ? "primary" : "outline"}
            disabled={disabled}
            onClick={() => onSelect(category, item)}
            aria-label={
              !item.compatible
                ? `${item.name} is not compatible with your current build`
                : item.selected
                  ? `${item.name} is already selected`
                  : `${hasCurrent ? "Replace with" : "Add"} ${item.name}`
            }
            className="mt-1 min-w-[76px]"
          >
            {item.selected ? "Selected" : item.compatible ? (hasCurrent ? "Replace" : "Add") : "Blocked"}
          </Button>
        </div>
      </div>
    </li>
  );
}
