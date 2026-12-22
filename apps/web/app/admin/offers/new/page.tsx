"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Search, X } from "lucide-react";

import { AdminEmpty, AdminError, AdminLoading, AdminPageHeader, AdminPanel, StatusPill } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import type { AdminProduct } from "@/lib/admin-types";
import { discountPct, offerStatus } from "@/lib/admin-types";
import { cn } from "@/lib/utils";

export default function NewOfferPickerPage() {
  const [items, setItems] = useState<AdminProduct[]>([]);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 280);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!cancelled) setLoading(true);
      try {
        const qs = new URLSearchParams({ approval: "approved", limit: "30" });
        if (debounced) qs.set("q", debounced);
        const data = await apiClient<{ items: AdminProduct[] }>(`/api/v1/admin/products?${qs.toString()}`);
        if (!cancelled) {
          setItems(data.items ?? []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load products");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [debounced, reloadKey]);

  return (
    <>
      <AdminPageHeader
        title="New offer"
        description="Choose an approved product to put on offer. Search by name or brand, then set the regular price, sale price and optional end date."
      >
        <Link href="/admin/offers" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
          Back to offers
        </Link>
      </AdminPageHeader>

      <div className="relative mb-4 max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <label htmlFor="picker-search" className="sr-only">
          Search approved products
        </label>
        <input
          id="picker-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search products by name or brand…"
          className="field h-11 pl-9 pr-9"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear product search"
            className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-[var(--radius-control)] text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {error ? <AdminError message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} /> : null}
      {loading && items.length === 0 ? <AdminLoading label="Loading products…" /> : null}

      {!loading && items.length === 0 && !error ? (
        <AdminEmpty title="No products found" description={debounced ? `Nothing matched “${debounced}”. Try a shorter word or a brand name.` : "There are no approved products yet."}>
          {debounced ? (
            <button type="button" onClick={() => setQuery("")} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Clear search
            </button>
          ) : null}
        </AdminEmpty>
      ) : null}

      {items.length > 0 ? (
        <AdminPanel className="divide-y divide-border">
          {items.map((product) => {
            const status = offerStatus(product);
            const pct = discountPct(product.price, product.compare_at_price);
            return (
              <div key={product.id} className="flex items-center gap-3 p-3.5">
                <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-media-stage">
                  {product.image_urls?.[0] ? (
                    <Image src={product.image_urls[0]} alt="" fill unoptimized sizes="56px" className="object-contain p-1.5" />
                  ) : null}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">{product.name}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {product.brand ?? "Unbranded"} · {product.category_name} · Stock {product.stock}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="price text-sm">৳{Number(product.price).toLocaleString("en-IN")}</span>
                    {status !== "none" ? (
                      <>
                        <Badge tone={status === "live" ? "success" : "warning"} variant="soft">
                          {status === "live" ? `On offer · -${pct}%` : "Offer ended"}
                        </Badge>
                      </>
                    ) : null}
                  </div>
                </div>
                <Link href={`/admin/offers/${product.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  {status === "none" ? "Set offer" : status === "live" ? "Edit offer" : "New offer"}
                  <ChevronRight aria-hidden="true" />
                </Link>
              </div>
            );
          })}
        </AdminPanel>
      ) : null}

      {loading && items.length > 0 ? <p className="mt-3 text-center text-xs text-muted-foreground">Updating results…</p> : null}
      <p className="mt-3 text-xs text-muted-foreground">Showing up to 30 approved products{debounced ? ` for “${debounced}”` : ""}. Refine the search to narrow the list.</p>
    </>
  );
}
