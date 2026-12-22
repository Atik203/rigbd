"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CircleAlert, Download, PackageSearch, RefreshCw, ShoppingBag } from "lucide-react";

import { ProductImage } from "@/components/product-image";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient, getSession, type OrderView } from "@/lib/api";
import { formatBDT } from "@/lib/format";
import { formatDhakaDateTime } from "@/lib/offers";
import { cn } from "@/lib/utils";

type Filter = "all" | "active" | "delivered" | "cancelled";

function isCod(order: OrderView): boolean {
  return order.payment_method === "cod" || order.payment_provider === "cod";
}

function allCancelled(order: OrderView): boolean {
  return order.sub_orders.length > 0 && order.sub_orders.every((s) => s.status === "cancelled");
}

function paymentBadge(order: OrderView): { tone: NonNullable<BadgeProps["tone"]>; label: string } {
  if (order.payment_status === "refunded") return { tone: "neutral", label: "Refunded" };
  if (order.payment_status === "unpaid" && allCancelled(order)) return { tone: "neutral", label: "No payment taken" };
  if (isCod(order)) {
    if (order.payment_status === "paid") return { tone: "success", label: "Paid · COD" };
    return { tone: "copper", label: "Cash on Delivery" };
  }
  if (order.payment_status === "paid") return { tone: "success", label: "Paid" };
  if (order.payment_status === "failed") return { tone: "danger", label: "Payment failed" };
  return { tone: "warning", label: "Payment pending" };
}

function overallBadge(order: OrderView): { tone: NonNullable<BadgeProps["tone"]>; label: string } {
  const statuses = order.sub_orders.map((s) => s.status);
  if (!statuses.length) return { tone: "neutral", label: "Placed" };
  if (statuses.every((s) => s === "cancelled")) return { tone: "danger", label: "Cancelled" };
  if (statuses.every((s) => s === "delivered" || s === "cancelled")) return { tone: "success", label: "Completed" };
  if (statuses.some((s) => s === "shipped" || s === "out_for_delivery")) return { tone: "info", label: "In transit" };
  if (statuses.some((s) => s === "packed" || s === "confirmed")) return { tone: "copper", label: "Processing" };
  return { tone: "warning", label: "Placed" };
}

function bucket(order: OrderView): Exclude<Filter, "all"> {
  const statuses = order.sub_orders.map((s) => s.status);
  if (statuses.every((s) => s === "cancelled")) return "cancelled";
  if (statuses.every((s) => s === "delivered" || s === "cancelled")) return "delivered";
  return "active";
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const user = await getSession();
        if (cancelled) return;
        if (!user) {
          setNeedsLogin(true);
          setError("Sign in to view your orders.");
          setOrders([]);
          return;
        }
        const data = await apiClient<{ orders: OrderView[] }>("/api/v1/orders");
        if (!cancelled) {
          setOrders(data.orders);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load orders");
          setOrders([]);
        }
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [reloadKey]);

  const counts = useMemo(() => {
    const list = orders ?? [];
    return {
      all: list.length,
      active: list.filter((o) => bucket(o) === "active").length,
      delivered: list.filter((o) => bucket(o) === "delivered").length,
      cancelled: list.filter((o) => bucket(o) === "cancelled").length,
    };
  }, [orders]);

  const visible = useMemo(() => {
    const list = orders ?? [];
    return filter === "all" ? list : list.filter((o) => bucket(o) === filter);
  }, [orders, filter]);

  const tabs: Array<{ id: Filter; label: string }> = [
    { id: "all", label: `All (${counts.all})` },
    { id: "active", label: `Active (${counts.active})` },
    { id: "delivered", label: `Delivered (${counts.delivered})` },
    { id: "cancelled", label: `Cancelled (${counts.cancelled})` },
  ];

  return (
    <main className="container-page py-8 sm:py-10">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          Home
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-foreground">My orders</span>
      </nav>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl leading-none tracking-tight sm:text-5xl">My orders</h1>
          <p className="mt-2 text-sm text-muted-foreground">Track deliveries, pay Cash on Delivery orders and download invoices.</p>
        </div>
        {orders && orders.length > 0 ? (
          <Link href="/catalog" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Continue shopping
          </Link>
        ) : null}
      </div>

      {error ? (
        <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-destructive/40 bg-destructive-soft px-4 py-3 text-sm text-destructive">
          <span className="flex items-start gap-2">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </span>
          {needsLogin ? (
            <Link href="/login?next=/orders" className={buttonVariants({ variant: "primary", size: "sm" })}>
              Sign in
            </Link>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => { setError(null); setOrders(null); setReloadKey((k) => k + 1); }}>
              <RefreshCw aria-hidden="true" /> Try again
            </Button>
          )}
        </div>
      ) : null}

      {orders === null ? (
        <div className="mt-6 flex flex-col gap-3" aria-busy="true">
          {[0, 1].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-[var(--radius-panel)] bg-surface-2" />
          ))}
          <p className="sr-only" role="status">Loading orders…</p>
        </div>
      ) : null}

      {orders !== null && orders.length === 0 && !needsLogin ? (
        <div className="mt-8 rounded-[var(--radius-panel)] border border-dashed border-border-strong bg-surface-1 px-6 py-14 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full border-2 border-primary bg-background text-primary-ink">
            <PackageSearch className="size-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-display text-2xl leading-none">No orders yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            When you place an order, it will appear here with live delivery status, tracking and an invoice.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/catalog" className={buttonVariants({ variant: "primary" })}>
              Browse catalog
            </Link>
            <Link href="/build-advisor" className={buttonVariants({ variant: "outline" })}>
              Build Advisor
            </Link>
          </div>
        </div>
      ) : null}

      {orders !== null && orders.length > 0 ? (
        <>
          <div className="mt-5 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter orders">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={filter === t.id}
                onClick={() => setFilter(t.id)}
                className={cn(
                  "inline-flex h-9 items-center rounded-[var(--radius-control)] border px-3 text-xs font-semibold transition-colors",
                  filter === t.id
                    ? "border-primary bg-primary-soft text-primary-ink"
                    : "border-border bg-surface-1 text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <p className="mt-6 rounded-[var(--radius-panel)] border border-dashed border-border-strong bg-surface-1 px-5 py-10 text-center text-sm text-muted-foreground">
              No orders in this view.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {visible.map((o) => {
                const pay = paymentBadge(o);
                const overall = overallBadge(o);
                const items = o.sub_orders.flatMap((s) => s.items);
                const itemCount = items.reduce((n, i) => n + i.quantity, 0);
                return (
                  <li key={o.id} className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/orders/${o.id}`} className="font-mono text-sm font-bold hover:text-primary-ink hover:underline">
                            {o.order_number}
                          </Link>
                          <Badge tone={pay.tone} variant="soft" dot>
                            {pay.label}
                          </Badge>
                          <Badge tone={overall.tone} variant="soft">
                            {overall.label}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Placed {formatDhakaDateTime(o.created_at)} · {itemCount} item{itemCount === 1 ? "" : "s"}
                        </p>
                      </div>
                      <p className="price shrink-0 text-xl">{formatBDT(o.total)}</p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <div className="flex -space-x-2" aria-hidden="true">
                        {items.slice(0, 4).map((item) => (
                          <span key={item.id} className="relative size-11 overflow-hidden rounded-[var(--radius-card)] border border-border bg-white">
                            <ProductImage src={item.image_snapshot} alt="" sizes="44px" className="object-contain p-1" compact />
                          </span>
                        ))}
                        {items.length > 4 ? (
                          <span className="grid size-11 place-items-center rounded-[var(--radius-card)] border border-border bg-surface-2 text-[10px] font-semibold text-muted-foreground">
                            +{items.length - 4}
                          </span>
                        ) : null}
                      </div>
                      <p className="min-w-0 flex-1 basis-52 truncate text-sm text-muted-foreground">
                        {items.map((i) => i.name_snapshot).slice(0, 2).join(" · ")}
                        {items.length > 2 ? ` · +${items.length - 2} more` : ""}
                      </p>
                      <div className="ml-auto flex flex-wrap items-center gap-2">
                        <a
                          href={`/api/v1/orders/${o.id}/invoice`}
                          download
                          className={buttonVariants({ variant: "ghost", size: "sm" })}
                        >
                          <Download aria-hidden="true" /> Invoice
                        </a>
                        <Link href={`/orders/${o.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                          View order
                        </Link>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="mt-5 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <ShoppingBag className="size-3.5" aria-hidden="true" /> Showing your latest {orders.length} order{orders.length === 1 ? "" : "s"}
          </p>
        </>
      ) : null}
    </main>
  );
}
