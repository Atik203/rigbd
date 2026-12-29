"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Banknote,
  Check,
  CircleAlert,
  CreditCard,
  Download,
  History,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Truck,
  Undo2,
} from "lucide-react";

import { ProductImage } from "@/components/product-image";
import { StripePaymentForm } from "@/components/stripe-payment-form";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient, type CartResult, type OrderView, type PaymentResult, type ReturnStatus } from "@/lib/api";
import { emitCartChange } from "@/lib/cart-events";
import { formatBDT } from "@/lib/format";
import { formatDhakaDateTime } from "@/lib/offers";
import { cn } from "@/lib/utils";

const STEPS = ["placed", "confirmed", "packed", "shipped", "out_for_delivery", "delivered"] as const;
const STEP_LABELS: Record<(typeof STEPS)[number], string> = {
  placed: "Order placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
};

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
    if (order.payment_status === "paid") return { tone: "success", label: "Paid · Cash on Delivery" };
    return { tone: "copper", label: "Cash on Delivery" };
  }
  if (order.payment_status === "paid") return { tone: "success", label: "Paid" };
  if (order.payment_status === "failed") return { tone: "danger", label: "Payment failed" };
  return { tone: "warning", label: "Payment pending" };
}

function overallStatus(order: OrderView): { label: string; tone: NonNullable<BadgeProps["tone"]> } {
  const statuses = order.sub_orders.map((s) => s.status);
  if (!statuses.length) return { label: "Placed", tone: "neutral" };
  if (statuses.every((s) => s === "cancelled")) return { label: "Cancelled", tone: "danger" };
  if (statuses.every((s) => s === "delivered" || s === "cancelled")) return { label: "Completed", tone: "success" };
  if (statuses.some((s) => s === "shipped" || s === "out_for_delivery")) return { label: "In transit", tone: "info" };
  if (statuses.some((s) => s === "packed" || s === "confirmed")) return { label: "Processing", tone: "copper" };
  return { label: "Placed", tone: "warning" };
}

function shipTone(status: string): NonNullable<BadgeProps["tone"]> {
  if (status === "delivered") return "success";
  if (status === "cancelled") return "danger";
  if (status === "placed") return "warning";
  if (status === "shipped" || status === "out_for_delivery") return "info";
  return "copper";
}

function zoneLabel(zone: string | undefined): string {
  return zone === "outside_dhaka" ? "Outside Dhaka" : "Inside Dhaka";
}

const RETURN_STATUS_META: Record<ReturnStatus, { label: string; tone: NonNullable<BadgeProps["tone"]> }> = {
  requested: { label: "Requested", tone: "warning" },
  approved: { label: "Approved", tone: "info" },
  received: { label: "Item received", tone: "copper" },
  refunded: { label: "Refunded", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

const ACTIVE_RETURN_STATUSES: ReturnStatus[] = ["requested", "approved", "received"];

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncTimedOut, setSyncTimedOut] = useState(false);
  const [placedParam, setPlacedParam] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [buyingAgain, setBuyingAgain] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [payOpen, setPayOpen] = useState(false);
  const [payLoading, setPayLoading] = useState(false);
  const [payResult, setPayResult] = useState<PaymentResult | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [payingMock, setPayingMock] = useState(false);
  const [returnItemId, setReturnItemId] = useState<string | null>(null);
  const [returnQty, setReturnQty] = useState(1);
  const [returnReason, setReturnReason] = useState("");
  const [returnBusy, setReturnBusy] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;
    const placed = new URLSearchParams(window.location.search).get("placed");
    const placedTimer = window.setTimeout(() => {
      if (!cancelled && placed) setPlacedParam(placed);
    }, 0);

    async function load(withSync: boolean) {
      try {
        const data = withSync
          ? await apiClient<{ order: OrderView }>(`/api/v1/orders/${id}/sync-payment`, { method: "POST" })
          : await apiClient<{ order: OrderView }>(`/api/v1/orders/${id}`);
        if (cancelled) return;
        setOrder(data.order);
        setError(null);
        const fullyCancelled =
          data.order.sub_orders.length > 0 && data.order.sub_orders.every((s) => s.status === "cancelled");
        // Only an unpaid online order is "awaiting confirmation"; a failed attempt is not polled.
        const unpaidOnline =
          data.order.payment_status === "unpaid" &&
          data.order.payment_provider !== "cod" &&
          data.order.payment_method !== "cod" &&
          !fullyCancelled;
        if (unpaidOnline && attempts < 4) {
          attempts += 1;
          setSyncing(true);
          setSyncTimedOut(false);
          timer = window.setTimeout(() => void load(attempts <= 2), attempts <= 2 ? 1500 : 3000);
        } else {
          setSyncing(false);
          setSyncTimedOut(unpaidOnline);
        }
      } catch (err) {
        if (!cancelled) {
          setSyncing(false);
          setError(err instanceof Error ? err.message : "Could not load order");
        }
      }
    }

    void load(true);
    return () => {
      cancelled = true;
      window.clearTimeout(placedTimer);
      if (timer) window.clearTimeout(timer);
    };
  }, [id, reloadKey]);

  async function startPayment() {
    if (payLoading) return;
    setPayLoading(true);
    setPayError(null);
    setPayOpen(true);
    setPayResult(null);
    try {
      const data = await apiClient<{ order: OrderView; payment: PaymentResult | null }>(`/api/v1/orders/${id}/pay`, {
        method: "POST",
      });
      setOrder(data.order);
      if (!data.payment) {
        setPayOpen(false);
        if (data.order.payment_status === "paid") setActionNotice("Payment received — your order is confirmed.");
        return;
      }
      setPayResult(data.payment);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Could not start payment");
    } finally {
      setPayLoading(false);
    }
  }

  async function confirmMockPayment() {
    if (payingMock) return;
    setPayingMock(true);
    setPayError(null);
    try {
      const data = await apiClient<{ order: OrderView }>("/api/v1/payments/mock/confirm", {
        method: "POST",
        body: JSON.stringify({ orderId: order?.id ?? id }),
      });
      setOrder(data.order);
      setPayOpen(false);
      setPayResult(null);
      setActionNotice("Payment received — your order is confirmed.");
      router.refresh();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Mock payment failed");
    } finally {
      setPayingMock(false);
    }
  }

  async function checkPayment() {
    setSyncing(true);
    setActionNotice(null);
    try {
      const data = await apiClient<{ order: OrderView }>(`/api/v1/orders/${id}/sync-payment`, { method: "POST" });
      setOrder(data.order);
      const pending = data.order.payment_status === "unpaid";
      setSyncTimedOut(pending || data.order.payment_status === "failed");
      setActionNotice(
        pending
          ? "Payment is still pending. If you were charged, it may take a moment — check again shortly."
          : data.order.payment_status === "failed"
            ? "Your last payment attempt failed. You can try again below."
            : "Payment confirmed.",
      );
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Could not check payment");
      setSyncTimedOut(true);
    } finally {
      setSyncing(false);
    }
  }

  async function cancelOrder() {
    if (busy) return;
    setBusy(true);
    setCancelError(null);
    try {
      const data = await apiClient<{ order: OrderView }>(`/api/v1/orders/${id}/cancel`, { method: "POST" });
      setOrder(data.order);
      setCancelOpen(false);
      setActionNotice("Order cancelled. Any items reserved for it have been returned to stock.");
      router.refresh();
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : "Could not cancel order");
    } finally {
      setBusy(false);
    }
  }

  function openReturn(itemId: string) {
    setReturnItemId(itemId);
    setReturnQty(1);
    setReturnReason("");
    setReturnError(null);
    setActionNotice(null);
  }

  async function submitReturn() {
    if (!order || !returnItemId || returnBusy) return;
    if (returnReason.trim().length < 5) {
      setReturnError("Please describe the issue in at least 5 characters.");
      return;
    }
    setReturnBusy(true);
    setReturnError(null);
    try {
      await apiClient(`/api/v1/orders/${order.id}/returns`, {
        method: "POST",
        body: JSON.stringify({ orderItemId: returnItemId, quantity: returnQty, reason: returnReason.trim() }),
      });
      const data = await apiClient<{ order: OrderView }>(`/api/v1/orders/${id}`);
      setOrder(data.order);
      setReturnItemId(null);
      setActionNotice("Return request submitted. Our team will review it and update this page.");
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : "Could not submit the return request");
    } finally {
      setReturnBusy(false);
    }
  }

  async function buyAgain() {
    if (!order || buyingAgain) return;
    setBuyingAgain(true);
    setActionNotice(null);
    try {
      let lastCart: CartResult | null = null;
      let added = 0;
      for (const sub of order.sub_orders) {
        for (const item of sub.items) {
          if (!item.product_id) continue;
          try {
            const data = await apiClient<{ cart: CartResult }>("/api/v1/cart/items", {
              method: "POST",
              body: JSON.stringify({ productId: item.product_id, quantity: item.quantity }),
            });
            lastCart = data.cart;
            added += 1;
          } catch {
            // Skip items that are no longer available.
          }
        }
      }
      if (lastCart) emitCartChange(lastCart);
      if (added === 0) {
        setActionNotice("These items are no longer available to reorder.");
      } else {
        router.push("/cart");
      }
    } finally {
      setBuyingAgain(false);
    }
  }

  if (error && !order) {
    return (
      <main className="container-page py-14 sm:py-20">
        <div className="mx-auto max-w-lg rounded-[var(--radius-panel)] border border-border bg-surface-1 p-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full border-2 border-destructive bg-destructive-soft text-destructive">
            <CircleAlert className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-3xl leading-none">We couldn&apos;t load this order</h1>
          <p role="alert" className="mt-2 text-sm text-muted-foreground">
            {error}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button type="button" variant="primary" onClick={() => { setError(null); setOrder(null); setReloadKey((k) => k + 1); }}>
              Try again
            </Button>
            <Link href="/orders?next=/orders" className={buttonVariants({ variant: "outline" })}>
              All orders
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="container-page py-8 sm:py-10" aria-busy="true">
        <div className="h-4 w-40 animate-pulse rounded bg-surface-2" />
        <div className="mt-4 h-10 w-72 max-w-full animate-pulse rounded bg-surface-2" />
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex flex-col gap-4">
            <div className="h-64 animate-pulse rounded-[var(--radius-panel)] bg-surface-2" />
          </div>
          <div className="h-72 animate-pulse rounded-[var(--radius-panel)] bg-surface-2" />
        </div>
        <p className="sr-only" role="status">Loading order…</p>
      </main>
    );
  }

  const pay = paymentBadge(order);
  const overall = overallStatus(order);
  const cod = isCod(order);
  const cancelledOrder = allCancelled(order);
  const canCancel = order.sub_orders.every((s) => ["placed", "confirmed"].includes(s.status));
  const address = order.shipping_address ?? {};
  const recipient = String(address.full_name ?? address.fullName ?? "");
  const phone = String(address.phone ?? "");
  const street = String(address.street ?? "");
  const city = String(address.city ?? "");
  const district = address.district ? String(address.district) : "";
  const postal = address.postal_code ?? address.postalCode;
  const awaitingOnline = (order.payment_status === "unpaid" || order.payment_status === "failed") && !cod && !cancelledOrder;
  const orderReturns = order.returns ?? [];
  const orderEvents = order.events ?? [];
  const refundTotal = Number(order.refund_total ?? 0);
  const deliveredItems = order.sub_orders.filter((s) => s.status === "delivered").flatMap((s) => s.items);
  const returnedQtyByItem = new Map<string, number>();
  const openReturnByItem = new Map<string, ReturnStatus>();
  for (const r of orderReturns) {
    if (r.status === "requested" || r.status === "approved" || r.status === "received" || r.status === "refunded") {
      returnedQtyByItem.set(r.order_item_id, (returnedQtyByItem.get(r.order_item_id) ?? 0) + r.quantity);
    }
    if (ACTIVE_RETURN_STATUSES.includes(r.status)) openReturnByItem.set(r.order_item_id, r.status);
  }

  return (
    <main className="container-page py-8 sm:py-10">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          Home
        </Link>
        <span className="mx-1.5">/</span>
        <Link href="/orders" className="hover:text-foreground">
          My orders
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-foreground">{order.order_number}</span>
      </nav>

      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-4xl leading-none tracking-tight sm:text-5xl">Order {order.order_number}</h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Badge tone={pay.tone} variant="soft" dot>
              {pay.label}
            </Badge>
            <Badge tone={overall.tone} variant="soft">
              {overall.label}
            </Badge>
            <span className="text-xs text-muted-foreground">Placed {formatDhakaDateTime(order.created_at)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {awaitingOnline ? (
            <Button type="button" variant="primary" size="sm" onClick={startPayment} disabled={payLoading}>
              <CreditCard aria-hidden="true" />
              {payLoading ? "Preparing…" : "Pay now"}
            </Button>
          ) : null}
          <a href={`/api/v1/orders/${order.id}/invoice`} download className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download aria-hidden="true" />
            Invoice PDF
          </a>
          <Button type="button" variant="outline" size="sm" onClick={buyAgain} disabled={buyingAgain}>
            <RotateCcw aria-hidden="true" />
            {buyingAgain ? "Adding…" : "Buy again"}
          </Button>
        </div>
      </div>

      {/* Contextual banners */}
      <div className="mt-5 flex flex-col gap-2" aria-live="polite">
        {placedParam === "cod" && cod && order.payment_status === "unpaid" && !order.sub_orders.every((s) => s.status === "cancelled") ? (
          <div className="flex items-start gap-3 rounded-[var(--radius-panel)] border border-success/40 bg-success-soft px-4 py-3.5 text-sm text-success">
            <Check className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Order placed successfully — pay on delivery.</p>
              <p className="mt-0.5 text-foreground/80">
                Keep <strong>{formatBDT(order.total)}</strong> ready in cash for the delivery rider. We&apos;ll confirm your order shortly.
              </p>
            </div>
          </div>
        ) : null}
        {placedParam === "1" && order.payment_status === "paid" ? (
          <div className="flex items-start gap-3 rounded-[var(--radius-panel)] border border-success/40 bg-success-soft px-4 py-3.5 text-sm text-success">
            <ShieldCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Payment received — your order is confirmed.</p>
              <p className="mt-0.5 text-foreground/80">We&apos;ll notify you when it is packed and shipped.</p>
            </div>
          </div>
        ) : null}
        {awaitingOnline ? (
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-panel)] border px-4 py-3 text-sm",
              syncTimedOut || !syncing ? "border-warning/50 bg-warning-soft text-foreground" : "border-primary/40 bg-primary-soft/50 text-foreground",
            )}
          >
            <span className="flex items-start gap-2.5">
              <RefreshCw className={cn("mt-0.5 size-4 shrink-0 text-primary-ink", syncing && "animate-spin")} aria-hidden="true" />
              {syncing
                ? "Confirming your payment with Stripe… this usually takes a few seconds."
                : order.payment_status === "failed"
                  ? "Your last payment attempt did not complete. You can try paying again below."
                  : "Payment is pending for this order. Complete it now to confirm your order."}
            </span>
            {!syncing ? (
              <span className="flex flex-wrap gap-2">
                {!payOpen ? (
                  <Button type="button" variant="primary" size="sm" onClick={startPayment} disabled={payLoading}>
                    <CreditCard aria-hidden="true" /> Pay now
                  </Button>
                ) : null}
                {syncTimedOut ? (
                  <Button type="button" variant="outline" size="sm" onClick={checkPayment}>
                    Check payment
                  </Button>
                ) : null}
              </span>
            ) : null}
          </div>
        ) : null}
        {actionNotice ? (
          <p role="status" className="rounded-[var(--radius-card)] border border-border bg-surface-2/60 px-4 py-2.5 text-sm text-foreground">
            {actionNotice}
          </p>
        ) : null}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex flex-col gap-4">
          {awaitingOnline && payOpen ? (
            <section className="rounded-[var(--radius-panel)] border border-primary/40 bg-surface-1 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl leading-none">Complete payment</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Pay <strong className="text-foreground">{formatBDT(order.total)}</strong> securely by card to confirm order {order.order_number}.
                  </p>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => setPayOpen(false)} disabled={payLoading}>
                  Close
                </Button>
              </div>
              <div className="mt-4">
                {payLoading ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    Preparing secure payment…
                  </p>
                ) : null}
                {payError ? (
                  <p role="alert" className="rounded-[var(--radius-card)] border border-destructive/40 bg-destructive-soft px-3 py-2 text-sm font-medium text-destructive">
                    {payError}
                  </p>
                ) : null}
                {payResult?.provider === "stripe" && payResult.clientSecret ? (
                  <StripePaymentForm
                    publishableKey={payResult.publishableKey}
                    clientSecret={payResult.clientSecret}
                    orderId={order.id}
                  />
                ) : null}
                {payResult?.provider === "mock" ? (
                  <div className="rounded-[var(--radius-card)] border border-border p-4">
                    <p className="text-sm text-muted-foreground">
                      Card payments are not configured on this deployment. Confirm below to mark the order paid.
                    </p>
                    <Button type="button" className="mt-3" size="lg" onClick={confirmMockPayment} disabled={payingMock}>
                      {payingMock ? "Confirming…" : `Confirm payment of ${formatBDT(order.total)}`}
                    </Button>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {order.sub_orders.map((sub, subIndex) => {
            const currentIdx = STEPS.indexOf(sub.status as (typeof STEPS)[number]);
            const cancelled = sub.status === "cancelled";
            return (
              <section key={sub.id} className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-2xl leading-none">
                    <Truck className="size-5 text-primary-ink" aria-hidden="true" />
                    {order.sub_orders.length > 1 ? `Shipment ${subIndex + 1} of ${order.sub_orders.length}` : "Delivery"}
                  </h2>
                  <Badge tone={shipTone(sub.status)} variant="soft" dot className="capitalize">
                    {sub.status.replaceAll("_", " ")}
                  </Badge>
                </div>

                {cancelled ? (
                  <p className="mt-4 rounded-[var(--radius-card)] border border-destructive/40 bg-destructive-soft px-4 py-3 text-sm text-destructive">
                    This shipment was cancelled.
                    {order.payment_status === "refunded" ? " Your payment has been marked for refund." : " Items have been returned to stock."}
                  </p>
                ) : (
                  <ol className="mt-5">
                    {STEPS.map((step, i) => {
                      const done = currentIdx >= i;
                      const current = currentIdx === i;
                      return (
                        <li key={step} className="flex gap-3">
                          <div className="flex flex-col items-center">
                            <span
                              className={cn(
                                "grid size-6 shrink-0 place-items-center rounded-full border-2 text-[10px] font-bold",
                                done ? "border-success bg-success text-white" : "border-border bg-surface-1 text-muted-foreground",
                                current && "ring-4 ring-success/15",
                              )}
                              aria-hidden="true"
                            >
                              {done ? <Check className="size-3.5" /> : i + 1}
                            </span>
                            {i < STEPS.length - 1 ? (
                              <span className={cn("my-0.5 w-0.5 flex-1", currentIdx > i ? "bg-success" : "bg-border")} aria-hidden="true" />
                            ) : null}
                          </div>
                          <div className={cn("min-w-0 flex-1", i < STEPS.length - 1 && "pb-4")}>
                            <p className={cn("text-sm leading-none", done ? "font-semibold text-foreground" : "text-muted-foreground")}>
                              {STEP_LABELS[step]}
                              {current ? <span className="sr-only"> (current status)</span> : null}
                            </p>
                            {current ? (
                              <p className="mt-1.5 text-xs text-muted-foreground">
                                Current status · updated {formatDhakaDateTime(sub.updated_at ?? sub.created_at)}
                              </p>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}

                {sub.courier || sub.tracking_code ? (
                  <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-[var(--radius-card)] border border-border bg-surface-2/50 px-3.5 py-2.5 text-sm">
                    <span className="flex items-center gap-2">
                      <Truck className="size-4 text-primary-ink" aria-hidden="true" />
                      <span className="text-muted-foreground">Courier</span>
                      <strong>{sub.courier ?? "RigBd Delivery"}</strong>
                    </span>
                    {sub.tracking_code ? (
                      <span>
                        <span className="text-muted-foreground">Tracking code </span>
                        <strong className="font-mono">{sub.tracking_code}</strong>
                      </span>
                    ) : null}
                  </div>
                ) : null}

                <ul className="mt-5 divide-y divide-border border-t border-border">
                  {sub.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 py-3 text-sm">
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-card)] border border-border bg-white">
                        <ProductImage src={item.image_snapshot} alt={item.name_snapshot} sizes="56px" className="object-contain p-1" compact />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-snug">{item.name_snapshot}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Qty {item.quantity} · {formatBDT(Number(item.price_snapshot))} each
                        </p>
                      </div>
                      <span className="price shrink-0 text-sm">{formatBDT(Number(item.price_snapshot) * item.quantity)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}

          {deliveredItems.length > 0 || orderReturns.length > 0 ? (
            <section id="returns" className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
              <h2 className="flex items-center gap-2 font-display text-2xl leading-none">
                <Undo2 className="size-5 text-primary-ink" aria-hidden="true" />
                Returns &amp; refunds
              </h2>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Delivered items can be returned. We review each request and refund approved returns to the original payment method, or in cash for Cash on Delivery orders.
              </p>

              {orderReturns.length > 0 ? (
                <ul className="mt-4 divide-y divide-border border-t border-border">
                  {orderReturns.map((r) => {
                    const meta = RETURN_STATUS_META[r.status];
                    return (
                      <li key={r.id} className="py-3 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium leading-snug">
                              {r.item_name ?? "Returned item"} × {r.quantity}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">Requested {formatDhakaDateTime(r.created_at)}</p>
                          </div>
                          <Badge tone={meta.tone} variant="soft">
                            {meta.label}
                          </Badge>
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground">Reason: {r.reason}</p>
                        {r.staff_note ? (
                          <p className="mt-1.5 rounded-[var(--radius-control)] border border-border bg-surface-2/60 px-3 py-2 text-xs text-foreground">
                            Team note: {r.staff_note}
                          </p>
                        ) : null}
                        {r.refund_amount ? (
                          <p className="mt-1.5 text-xs font-medium text-success">Refunded {formatBDT(Number(r.refund_amount))}</p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {deliveredItems.length > 0 ? (
                <div className="mt-4 border-t border-border pt-4">
                  <p className="text-sm font-semibold">Return an item</p>
                  <ul className="mt-2 flex flex-col gap-2">
                    {deliveredItems.map((item) => {
                      const returned = returnedQtyByItem.get(item.id) ?? 0;
                      const remaining = item.quantity - returned;
                      const openStatus = openReturnByItem.get(item.id);
                      const isOpen = returnItemId === item.id;
                      return (
                        <li key={item.id} className="rounded-[var(--radius-card)] border border-border bg-background/50 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-medium leading-snug">{item.name_snapshot}</p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Qty {item.quantity}
                                {returned > 0 ? ` · ${returned} returned/in progress` : ""}
                              </p>
                            </div>
                            {openStatus ? (
                              <Badge tone={RETURN_STATUS_META[openStatus].tone} variant="soft">
                                Return {RETURN_STATUS_META[openStatus].label.toLowerCase()}
                              </Badge>
                            ) : remaining <= 0 ? (
                              <span className="text-xs text-muted-foreground">Return limit reached</span>
                            ) : !isOpen ? (
                              <Button type="button" variant="outline" size="sm" onClick={() => openReturn(item.id)}>
                                Request return
                              </Button>
                            ) : null}
                          </div>
                          {isOpen ? (
                            <div className="mt-3 flex flex-col gap-2">
                              <div className="flex flex-wrap gap-2">
                                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                                  Quantity
                                  <select value={returnQty} onChange={(e) => setReturnQty(Number(e.target.value))} className="field h-9 w-24">
                                    {Array.from({ length: remaining }, (_, i) => i + 1).map((n) => (
                                      <option key={n} value={n}>
                                        {n}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground">
                                  What went wrong?
                                  <textarea
                                    value={returnReason}
                                    onChange={(e) => setReturnReason(e.target.value.slice(0, 500))}
                                    rows={2}
                                    placeholder="e.g. Arrived damaged, wrong item, not as described…"
                                    className="field min-h-[64px] resize-y"
                                  />
                                </label>
                              </div>
                              {returnError ? (
                                <p role="alert" className="text-xs font-medium text-destructive">
                                  {returnError}
                                </p>
                              ) : null}
                              <div className="flex flex-wrap gap-2">
                                <Button type="button" size="sm" onClick={() => void submitReturn()} disabled={returnBusy}>
                                  {returnBusy ? "Submitting…" : "Submit return request"}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setReturnItemId(null);
                                    setReturnError(null);
                                  }}
                                  disabled={returnBusy}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}

          {orderEvents.length > 0 ? (
            <section className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
              <h2 className="flex items-center gap-2 font-display text-2xl leading-none">
                <History className="size-5 text-primary-ink" aria-hidden="true" />
                Order history
              </h2>
              <ol className="mt-4 flex flex-col border-l-2 border-border pl-4">
                {orderEvents.map((event) => (
                  <li key={event.id} className="relative pb-3.5 text-sm last:pb-0">
                    <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-surface-1 bg-primary" aria-hidden="true" />
                    <p className="leading-snug text-foreground">{event.message}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{formatDhakaDateTime(event.created_at)}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {canCancel ? (
            <section className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
              {!cancelOpen ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl leading-none">Need to cancel?</h2>
                    <p className="mt-1 text-xs text-muted-foreground">You can cancel while the order is still being prepared.</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" className="text-destructive" onClick={() => { setCancelOpen(true); setCancelError(null); }}>
                    Cancel order
                  </Button>
                </div>
              ) : (
                <div role="alertdialog" aria-labelledby="cancel-title" className="flex flex-col gap-3">
                  <div>
                    <h2 id="cancel-title" className="font-display text-xl leading-none">Cancel this order?</h2>
                    <p className="mt-1.5 text-sm text-muted-foreground">
                      Items return to stock immediately.{" "}
                      {cod
                        ? "No payment was taken for this Cash on Delivery order."
                        : order.payment_status === "paid"
                          ? "Your paid amount will be marked for refund to the original payment method."
                          : "No payment has been taken yet."}
                    </p>
                  </div>
                  {cancelError ? (
                    <p role="alert" className="text-sm font-medium text-destructive">
                      {cancelError}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" className="text-destructive" disabled={busy} onClick={cancelOrder}>
                      {busy ? "Cancelling…" : "Yes, cancel order"}
                    </Button>
                    <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setCancelOpen(false)}>
                      Keep order
                    </Button>
                  </div>
                </div>
              )}
            </section>
          ) : null}
        </div>

        <aside className="flex flex-col gap-3 lg:sticky lg:top-[calc(var(--site-header-h)+20px)]">
          <section className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
            <h2 className="font-display text-2xl leading-none">Order summary</h2>
            <dl className="mt-4 flex flex-col gap-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="price text-base">{formatBDT(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Delivery ({zoneLabel(order.delivery_zone)})</dt>
                <dd className="font-semibold">{formatBDT(order.delivery_fee)}</dd>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-border pt-3">
                <dt className="font-semibold">Total</dt>
                <dd className="price text-2xl">{formatBDT(order.total)}</dd>
              </div>
              {refundTotal > 0 ? (
                <div className="flex justify-between gap-3 border-t border-border pt-2 text-sm">
                  <dt className="text-muted-foreground">{order.payment_status === "refunded" ? "Refunded (full)" : "Refunded (partial)"}</dt>
                  <dd className="font-semibold text-success">− {formatBDT(refundTotal)}</dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-4 flex flex-col gap-2 rounded-[var(--radius-card)] border border-border bg-surface-2/50 p-3 text-xs leading-relaxed text-muted-foreground">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                {cod ? <Banknote className="size-4 text-primary-ink" aria-hidden="true" /> : <ShieldCheck className="size-4 text-primary-ink" aria-hidden="true" />}
                {cod ? "Cash on Delivery" : "Card payment (Stripe)"}
              </p>
              {cod
                ? order.payment_status === "paid"
                  ? <p>Collected on delivery. Thank you!</p>
                  : <p>Pay <strong className="text-foreground">{formatBDT(order.total)}</strong> in cash to the delivery rider when your order arrives.</p>
                : order.payment_status === "paid"
                  ? <p>Paid {order.paid_at ? formatDhakaDateTime(order.paid_at) : ""}{order.payment_ref ? ` · Ref ${order.payment_ref}` : ""}</p>
                  : order.payment_status === "refunded"
                    ? <p>Payment refunded to your original payment method.</p>
                    : cancelledOrder
                      ? <p>No payment was taken for this cancelled order.</p>
                      : (
                        <div className="flex flex-col gap-2">
                          <p>
                            {order.payment_status === "failed"
                              ? "Your last payment attempt failed. You can try again safely."
                              : "Payment is pending for this order. Complete it securely with Stripe."}
                          </p>
                          <Button type="button" variant="primary" size="sm" onClick={startPayment} disabled={payLoading}>
                            <CreditCard aria-hidden="true" />
                            {payLoading ? "Preparing…" : `Pay now · ${formatBDT(order.total)}`}
                          </Button>
                        </div>
                      )}
            </div>
          </section>

          <section className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
            <h2 className="flex items-center gap-2 font-display text-2xl leading-none">
              <MapPin className="size-5 text-primary-ink" aria-hidden="true" />
              Delivery address
            </h2>
            <div className="mt-3 text-sm leading-relaxed">
              <p className="font-semibold">{recipient || "Customer"}</p>
              {phone ? <p className="text-muted-foreground">{phone}</p> : null}
              <p className="mt-1 text-muted-foreground">
                {[street, city, district, postal ? String(postal) : ""].filter(Boolean).join(", ") || "No address on file"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{zoneLabel(order.delivery_zone)} delivery</p>
            </div>
          </section>

          <Link href="/orders" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "w-full")}>
            ← Back to all orders
          </Link>
        </aside>
      </div>
    </main>
  );
}
