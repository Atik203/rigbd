"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";

import { AdminEmpty, AdminError, AdminLoading, AdminPageHeader, AdminPanel, StatusPill } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import type { AdminProduct } from "@/lib/admin-types";
import { discountPct, offerStatus } from "@/lib/admin-types";
import { formatDhakaDateTime } from "@/lib/offers";
import { cn } from "@/lib/utils";

type Tab = "all" | "live" | "ended";

export default function AdminOffersPage() {
  const [items, setItems] = useState<AdminProduct[]>([]);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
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
        const qs = new URLSearchParams({ offer: "1", limit: "200" });
        if (debounced) qs.set("q", debounced);
        const data = await apiClient<{ items: AdminProduct[] }>(`/api/v1/admin/products?${qs.toString()}`);
        if (!cancelled) {
          setItems(data.items ?? []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load offers");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, debounced ? 0 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [debounced, reloadKey]);

  async function endOffer(product: AdminProduct) {
    setBusyId(product.id);
    setError(null);
    try {
      await apiClient(`/api/v1/admin/products/${product.id}`, {
        method: "PATCH",
        body: JSON.stringify({ compareAtPrice: null, dealEndsAt: null }),
      });
      setItems((list) => list.filter((p) => p.id !== product.id));
      setConfirmId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not end offer");
    } finally {
      setBusyId(null);
    }
  }

  const liveCount = items.filter((p) => offerStatus(p) === "live").length;
  const endedCount = items.filter((p) => offerStatus(p) === "ended").length;
  const visible = items.filter((p) => (tab === "all" ? true : offerStatus(p) === tab));
  const hasFilters = Boolean(debounced) || tab !== "all";

  return (
    <>
      <AdminPageHeader
        title="Offers"
        description="Time-boxed price cuts. Live offers appear in the home page Current offers rail, the catalog's On offer filter, product cards and product pages."
      >
        <Link href="/admin/offers/new" className={buttonVariants({ variant: "primary", size: "sm" })}>
          <Plus aria-hidden="true" /> New offer
        </Link>
      </AdminPageHeader>

      {error ? (
        <div className="mb-4">
          <AdminError message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter offers by status">
          {(
            [
              { id: "all", label: `All (${items.length})` },
              { id: "live", label: `Live (${liveCount})` },
              { id: "ended", label: `Ended (${endedCount})` },
            ] as Array<{ id: Tab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={cn(
                "h-9 rounded-[var(--radius-control)] border px-3 text-xs font-semibold transition-colors",
                tab === t.id ? "border-foreground bg-foreground text-background" : "border-border bg-surface-1 hover:border-border-strong",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <label htmlFor="offer-search" className="sr-only">
            Search offers
          </label>
          <input
            id="offer-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by product or brand…"
            className="field pl-9 pr-9"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear offer search"
              className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-[var(--radius-control)] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {loading && items.length === 0 ? <AdminLoading label="Loading offers…" /> : null}

      {!loading && visible.length === 0 && !error ? (
        hasFilters ? (
          <AdminEmpty title="No offers match" description="Try a different search term or status filter.">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setQuery("");
                setTab("all");
              }}
            >
              Clear filters
            </Button>
          </AdminEmpty>
        ) : (
          <AdminEmpty
            title="No live offers yet"
            description="Create an offer to lower a product's price with an optional end date. The home page Current offers section stays hidden until at least one offer is live."
          >
            <Link href="/admin/offers/new" className={buttonVariants({ variant: "primary", size: "sm" })}>
              <Plus aria-hidden="true" /> Create an offer
            </Link>
          </AdminEmpty>
        )
      ) : null}

      {visible.length > 0 ? (
        <AdminPanel className="divide-y divide-border">
          {visible.map((product) => {
            const status = offerStatus(product);
            const busy = busyId === product.id;
            const pct = discountPct(product.price, product.compare_at_price);
            return (
              <div key={product.id} className="p-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-media-stage">
                      {product.image_urls?.[0] ? (
                        <Image src={product.image_urls[0]} alt="" fill unoptimized sizes="56px" className="object-contain p-1.5" />
                      ) : null}
                    </span>
                    <div className="min-w-0">
                      <Link href={`/products/${product.slug}`} target="_blank" className="line-clamp-2 text-sm font-semibold leading-snug hover:text-primary-ink">
                        {product.name}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {product.brand ?? "Unbranded"} · {product.category_name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <StatusPill tone={status === "live" ? "success" : "warning"}>{status === "live" ? "live" : "ended"}</StatusPill>
                        {pct > 0 ? <Badge tone="sale" variant="soft">-{pct}%</Badge> : null}
                      </div>
                    </div>
                  </div>

                  <dl className="grid shrink-0 grid-cols-3 gap-x-5 gap-y-1 text-xs lg:w-[330px]">
                    <div>
                      <dt className="text-muted-foreground">Sale price</dt>
                      <dd className="price mt-0.5 text-base text-sale">৳{Number(product.price).toLocaleString("en-IN")}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Regular</dt>
                      <dd className="price mt-0.5 text-base text-muted-foreground line-through">৳{Number(product.compare_at_price).toLocaleString("en-IN")}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Ends</dt>
                      <dd className="mt-0.5 font-medium leading-snug">
                        {product.deal_ends_at ? formatDhakaDateTime(product.deal_ends_at) : "No end date"}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link href={`/admin/offers/${product.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      <Pencil aria-hidden="true" /> Edit
                    </Link>
                    <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setConfirmId(product.id)}>
                      <Trash2 aria-hidden="true" /> End offer
                    </Button>
                  </div>
                </div>

                {confirmId === product.id ? (
                  <div role="alertdialog" aria-label="Confirm ending offer" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-destructive/40 bg-destructive-soft px-3.5 py-2.5">
                    <p className="text-sm text-destructive">
                      End this offer? The discount display is removed and ৳{Number(product.price).toLocaleString("en-IN")} stays as the normal price.
                    </p>
                    <div className="flex items-center gap-2">
                      <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => endOffer(product)}>
                        {busy ? "Ending…" : "End offer"}
                      </Button>
                      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setConfirmId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </AdminPanel>
      ) : null}

      {loading && items.length > 0 ? <p className="mt-3 text-center text-xs text-muted-foreground">Updating…</p> : null}
    </>
  );
}
