"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Search, X } from "lucide-react";

import { AdminEmpty, AdminError, AdminLoading, AdminPageHeader, AdminPanel, StatusPill } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import type { AdminProduct } from "@/lib/admin-types";
import { cn } from "@/lib/utils";

type ApprovalTab = "pending" | "approved" | "rejected";

const TABS: Array<{ id: ApprovalTab; label: string }> = [
  { id: "pending", label: "Pending" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
];

function toneFor(status: AdminProduct["approval_status"]): "warning" | "success" | "danger" {
  if (status === "approved") return "success";
  if (status === "rejected") return "danger";
  return "warning";
}

export default function AdminProductsPage() {
  const [tab, setTab] = useState<ApprovalTab>("pending");
  const [items, setItems] = useState<AdminProduct[]>([]);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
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
        const qs = new URLSearchParams({ approval: tab, limit: "100" });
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
  }, [tab, debounced, reloadKey]);

  async function setApproval(product: AdminProduct, approvalStatus: ApprovalTab) {
    setBusyId(product.id);
    setError(null);
    try {
      const data = await apiClient<{ product: AdminProduct }>(`/api/v1/admin/products/${product.id}`, {
        method: "PATCH",
        body: JSON.stringify({ approvalStatus }),
      });
      setItems((list) => list.map((p) => (p.id === product.id ? { ...p, approval_status: data.product.approval_status } : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update product");
    } finally {
      setBusyId(null);
    }
  }

  const visible = items.filter((p) => p.approval_status === tab);

  return (
    <>
      <AdminPageHeader
        title="Product approvals"
        description="Seller-submitted products stay hidden from the storefront until an admin approves them."
      />

      {error ? (
        <div className="mb-4">
          <AdminError message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter products by approval status">
          {TABS.map((t) => (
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
          <label htmlFor="product-approval-search" className="sr-only">
            Search {tab} products
          </label>
          <input
            id="product-approval-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products…"
            className="field pl-9 pr-9"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear product search"
              className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-[var(--radius-control)] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {loading && items.length === 0 ? <AdminLoading label="Loading products…" /> : null}

      {!loading && visible.length === 0 && !error ? (
        <AdminEmpty
          title={tab === "pending" ? "Nothing waiting for approval" : tab === "approved" ? "No approved products found" : "No rejected products"}
          description={debounced ? `No ${tab} products matched “${debounced}”.` : tab === "pending" ? "New seller submissions will appear here." : undefined}
        />
      ) : null}

      {visible.length > 0 ? (
        <AdminPanel className="divide-y divide-border">
          {visible.map((product) => {
            const busy = busyId === product.id;
            return (
              <div key={product.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-media-stage">
                  {product.image_urls?.[0] ? (
                    <Image src={product.image_urls[0]} alt="" fill unoptimized sizes="56px" className="object-contain p-1.5" />
                  ) : null}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/products/${product.slug}`} target="_blank" className="line-clamp-2 text-sm font-semibold leading-snug hover:text-primary-ink">
                    {product.name}
                  </Link>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {product.brand ?? "Unbranded"} · {product.category_name} · Sold by {product.seller_shop_name ?? "RigBd"}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <span className="price text-sm">৳{Number(product.price).toLocaleString("en-IN")}</span>
                    <span className="text-xs text-muted-foreground">Stock {product.stock}</span>
                    <StatusPill tone={toneFor(product.approval_status)}>{product.approval_status}</StatusPill>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {product.approval_status !== "approved" ? (
                    <Button type="button" size="sm" disabled={busy} onClick={() => setApproval(product, "approved")}>
                      <Check aria-hidden="true" /> Approve
                    </Button>
                  ) : null}
                  {product.approval_status !== "rejected" ? (
                    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setApproval(product, "rejected")}>
                      Reject
                    </Button>
                  ) : null}
                  {product.approval_status === "approved" ? (
                    <Link href={`/admin/offers/${product.id}`} className="text-xs font-semibold text-primary-ink underline underline-offset-4">
                      Set offer
                    </Link>
                  ) : null}
                </div>
              </div>
            );
          })}
        </AdminPanel>
      ) : null}

      {loading && items.length > 0 ? <p className="mt-3 text-center text-xs text-muted-foreground">Updating…</p> : null}
    </>
  );
}
