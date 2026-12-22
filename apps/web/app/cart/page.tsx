"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ProductImage } from "@/components/product-image";
import { buttonVariants } from "@/components/ui/button";
import { apiClient, getSession, type CartResult } from "@/lib/api";
import { formatBDT } from "@/lib/format";

export default function CartPage() {
  const [cart, setCart] = useState<CartResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const user = await getSession();
      if (cancelled) return;
      if (!user) throw new Error("Sign in to view your cart.");
      const data = await apiClient<{ cart: CartResult }>("/api/v1/cart");
      if (!cancelled) {
        setCart(data.cart);
        setError(null);
      }
    })().catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Could not load cart");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function patchItem(cartItemId: string, quantity: number) {
    try {
      const data = await apiClient<{ cart: CartResult }>(`/api/v1/cart/items/${cartItemId}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity }),
      });
      setCart(data.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function removeItem(cartItemId: string) {
    try {
      const data = await apiClient<{ cart: CartResult }>(`/api/v1/cart/items/${cartItemId}`, {
        method: "DELETE",
      });
      setCart(data.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove failed");
    }
  }

  if (error && !cart) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
        <p className="label-mono text-primary">[ Cart ]</p>
        <h1 className="mt-1 font-display text-4xl tracking-tight sm:text-5xl">YOUR CART</h1>
        <p className="mt-4 text-muted-foreground">{error}</p>
        <Link href="/login" className={buttonVariants({ className: "mt-4" })}>
          Sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <p className="label-mono text-primary">[ Cart ]</p>
      <h1 className="mt-1 font-display text-4xl tracking-tight sm:text-5xl">YOUR CART</h1>
      {!cart ? (
        <p className="mt-6 text-muted-foreground">Loading cart…</p>
      ) : cart.items.length === 0 ? (
        <div className="mt-8 text-center">
          <p className="text-muted-foreground">Your cart is empty.</p>
          <Link href="/catalog" className={buttonVariants({ className: "mt-4" })}>
            Browse catalog
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="flex flex-col gap-3">
            {cart.items.map((item) => (
              <div key={item.cart_item_id} className="flex gap-4 rounded-[var(--radius)] border p-3">
                <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-[var(--radius)] border border-foreground/15 bg-white">
                  <ProductImage src={item.image_urls?.[0]} alt={item.name} sizes="96px" className="object-contain p-1" compact />
                </div>
                <div className="flex flex-1 flex-col gap-1">
                  <Link href={`/products/${item.slug}`} className="font-medium hover:underline">
                    {item.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {item.brand ?? ""} · {item.seller_shop_name ?? ""}
                  </p>
                  <div className="mt-auto flex items-center gap-2">
                    <button
                      className="rounded border px-2 py-0.5"
                      onClick={() => patchItem(item.cart_item_id, item.quantity - 1)}
                      aria-label="Decrease quantity"
                    >
                      −
                    </button>
                    <span className="w-8 text-center text-sm">{item.quantity}</span>
                    <button
                      className="rounded border px-2 py-0.5"
                      onClick={() => patchItem(item.cart_item_id, item.quantity + 1)}
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                    <button
                      className="ml-2 text-sm text-destructive underline"
                      onClick={() => removeItem(item.cart_item_id)}
                    >
                      Remove
                    </button>
                    <span className="ml-auto font-semibold">{formatBDT(Number(item.price) * item.quantity)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <aside className="h-fit rounded-[var(--radius)] border p-4">
            <h2 className="font-semibold">Summary</h2>
            <dl className="mt-3 flex flex-col gap-1 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatBDT(cart.subtotal)}</dd></div>
              <div className="flex justify-between">
                <dt>Delivery ({cart.sellersCount} seller{cart.sellersCount === 1 ? "" : "s"})</dt>
                <dd>{cart.deliveryFee === 0 ? "Free" : formatBDT(cart.deliveryFee)}</dd>
              </div>
              <div className="flex justify-between border-t pt-2 text-base font-bold">
                <dt>Total</dt><dd>{formatBDT(cart.total)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">
              Delivery ৳60 per seller, free on orders over ৳50,000.
            </p>
            <Link href="/checkout" className={buttonVariants({ size: "lg", className: "mt-4 w-full" })}>
              Proceed to checkout
            </Link>
          </aside>
        </div>
      )}
      {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}
    </main>
  );
}
