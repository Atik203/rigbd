"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Banknote, Minus, Plus, ShieldCheck, ShoppingCart, Trash2, Truck } from "lucide-react";

import { ProductImage } from "@/components/product-image";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient, getSession, type CartResult } from "@/lib/api";
import { emitCartChange } from "@/lib/cart-events";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function CartPage() {
  const [cart, setCart] = useState<CartResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [zone, setZone] = useState<"inside_dhaka" | "outside_dhaka">("inside_dhaka");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const user = await getSession();
        if (cancelled) return;
        if (!user) {
          setNeedsLogin(true);
          setError("Sign in to view your cart.");
          return;
        }
        const data = await apiClient<{ cart: CartResult }>("/api/v1/cart");
        if (cancelled) return;
        setCart(data.cart);
        setError(null);
        emitCartChange(data.cart);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load cart");
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [reloadKey]);

  async function patchItem(cartItemId: string, quantity: number) {
    setBusyId(cartItemId);
    setError(null);
    try {
      const data = await apiClient<{ cart: CartResult }>(`/api/v1/cart/items/${cartItemId}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity }),
      });
      setCart(data.cart);
      emitCartChange(data.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function removeItem(cartItemId: string) {
    setBusyId(cartItemId);
    setError(null);
    try {
      const data = await apiClient<{ cart: CartResult }>(`/api/v1/cart/items/${cartItemId}`, { method: "DELETE" });
      setCart(data.cart);
      emitCartChange(data.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove failed");
    } finally {
      setBusyId(null);
    }
  }

  if (!cart && error) {
    return (
      <main className="container-page py-14 sm:py-20">
        <div className="mx-auto max-w-lg rounded-[var(--radius-panel)] border border-border bg-surface-1 p-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full border-2 border-primary bg-background text-primary-ink">
            <ShoppingCart className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-3xl leading-none">Your cart</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {needsLogin ? (
              <>
                <Link href="/login?next=/cart" className={buttonVariants({ variant: "primary" })}>
                  Sign in
                </Link>
                <Link href="/register" className={buttonVariants({ variant: "outline" })}>
                  Create account
                </Link>
              </>
            ) : (
              <Button type="button" variant="outline" onClick={() => { setError(null); setReloadKey((k) => k + 1); }}>
                Try again
              </Button>
            )}
            <Link href="/catalog" className={buttonVariants({ variant: "ghost" })}>
              Browse catalog
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const itemCount = cart ? cart.items.reduce((sum, item) => sum + item.quantity, 0) : 0;
  const zoneRates = cart?.deliveryZones ?? { insideDhaka: 80, outsideDhaka: 130 };
  const deliveryFee =
    cart && cart.items.length > 0 ? (zone === "inside_dhaka" ? zoneRates.insideDhaka : zoneRates.outsideDhaka) : 0;
  const estimatedTotal = Number(cart?.subtotal ?? 0) + deliveryFee;

  return (
    <main className="container-page py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
            <Link href="/" className="hover:text-foreground">
              Home
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-foreground">Cart</span>
          </nav>
          <h1 className="mt-2 font-display text-4xl leading-none tracking-tight sm:text-5xl">Your cart</h1>
        </div>
        {cart && cart.items.length > 0 ? (
          <p className="font-mono text-sm text-muted-foreground">
            {itemCount} item{itemCount === 1 ? "" : "s"} shipped by RigBd
          </p>
        ) : null}
      </div>

      {!cart ? (
        <p role="status" className="mt-8 text-sm text-muted-foreground">
          Loading cart…
        </p>
      ) : cart.items.length === 0 ? (
        <div className="mt-8 rounded-[var(--radius-panel)] border border-dashed border-border-strong bg-surface-1 px-6 py-14 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full border-2 border-primary bg-background text-primary-ink">
            <ShoppingCart className="size-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-display text-2xl leading-none">Your cart is empty</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Browse the catalog for components, laptops, monitors and gear — or let the Build Advisor pick compatible
            parts from your budget.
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
      ) : (
        <>
          {error ? (
            <div role="alert" className="mt-4 rounded-[var(--radius-control)] border border-destructive/40 bg-destructive-soft px-4 py-2.5 text-sm font-medium text-destructive">
              {error}
            </div>
          ) : null}
          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <ul className="flex flex-col gap-3">
              {cart.items.map((item) => {
                const busy = busyId === item.cart_item_id;
                const maxQty = Math.max(1, item.stock);
                return (
                  <li key={item.cart_item_id} className="flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-1 p-3 sm:flex-row sm:p-4">
                    <Link
                      href={`/products/${item.slug}`}
                      className="relative h-28 w-full shrink-0 overflow-hidden rounded-[var(--radius-card)] border border-border bg-media-stage sm:h-28 sm:w-32"
                    >
                      <ProductImage src={item.image_urls?.[0]} alt={item.name} sizes="128px" className="object-contain p-3" compact />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                        <div className="min-w-0">
                          <p className="tag text-primary-ink">{item.brand ?? item.category_slug}</p>
                          <Link href={`/products/${item.slug}`} className="mt-0.5 block text-[0.95rem] font-semibold leading-snug hover:text-primary-ink">
                            {item.name}
                          </Link>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Sold by RigBd · {formatBDT(item.price)} each
                          </p>
                        </div>
                        <p className="price shrink-0 text-xl">{formatBDT(Number(item.price) * item.quantity)}</p>
                      </div>

                      <div className="mt-auto flex flex-wrap items-center gap-3 pt-3">
                        <div className="flex h-10 items-center rounded-[var(--radius-control)] border border-border-strong bg-surface-1">
                          <button
                            type="button"
                            disabled={busy || item.quantity <= 1}
                            onClick={() => patchItem(item.cart_item_id, item.quantity - 1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="grid h-full w-9 place-items-center rounded-l-[var(--radius-control)] hover:bg-accent disabled:opacity-40"
                          >
                            <Minus className="size-3.5" aria-hidden="true" />
                          </button>
                          <span className="w-9 text-center font-mono text-sm font-semibold tabular" aria-label={`Quantity: ${item.quantity}`}>
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={busy || item.quantity >= maxQty}
                            onClick={() => patchItem(item.cart_item_id, item.quantity + 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="grid h-full w-9 place-items-center rounded-r-[var(--radius-control)] hover:bg-accent disabled:opacity-40"
                          >
                            <Plus className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        {item.quantity >= maxQty ? <span className="text-xs text-muted-foreground">Max stock reached</span> : null}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => removeItem(item.cart_item_id)}
                          aria-label={`Remove ${item.name} from cart`}
                          className={cn(
                            "ml-auto inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-xs font-semibold text-destructive hover:bg-destructive-soft disabled:opacity-50",
                          )}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          {busy ? "Updating…" : "Remove"}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <aside className="flex flex-col gap-3 lg:sticky lg:top-[calc(var(--site-header-h)+20px)]">
              <div className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-5">
                <h2 className="font-display text-2xl leading-none">Order summary</h2>
                <dl className="mt-4 flex flex-col gap-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Subtotal</dt>
                    <dd className="price text-base">{formatBDT(cart.subtotal)}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-3">
                    <dt className="text-muted-foreground">Delivery area</dt>
                    <dd className="flex gap-1.5" role="group" aria-label="Delivery area estimate">
                      {(
                        [
                          ["inside_dhaka", `Inside Dhaka ৳${zoneRates.insideDhaka}`],
                          ["outside_dhaka", `Outside ৳${zoneRates.outsideDhaka}`],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={zone === id}
                          onClick={() => setZone(id)}
                          className={cn(
                            "rounded-[var(--radius-chip)] border px-2 py-1 text-[11px] font-semibold transition-colors",
                            zone === id
                              ? "border-primary bg-primary-soft text-primary-ink"
                              : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Delivery ({zone === "inside_dhaka" ? "Inside Dhaka" : "Outside Dhaka"})</dt>
                    <dd className="font-semibold text-foreground">{formatBDT(deliveryFee)}</dd>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-border pt-3">
                    <dt className="font-semibold">Total</dt>
                    <dd className="price text-2xl">{formatBDT(estimatedTotal)}</dd>
                  </div>
                </dl>
                <Link href={`/checkout?zone=${zone}`} className={buttonVariants({ size: "lg", className: "mt-4 w-full" })}>
                  Proceed to checkout
                  <ArrowRight aria-hidden="true" />
                </Link>
                <Link href="/catalog" className="mt-3 block text-center text-sm font-medium text-primary-ink underline underline-offset-4">
                  Continue shopping
                </Link>
              </div>

              <ul className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-border bg-surface-2/50 p-4 text-xs leading-relaxed text-muted-foreground">
                <li className="flex items-start gap-2.5">
                  <Truck className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                  Inside Dhaka ৳80 · Outside Dhaka ৳130. Delivered across Bangladesh.
                </li>
                <li className="flex items-start gap-2.5">
                  <Banknote className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                  Cash on Delivery available — pay when your order arrives.
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                  Card payments are processed securely by Stripe at checkout.
                </li>
              </ul>
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
