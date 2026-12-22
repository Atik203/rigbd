"use client";

import Link from "next/link";
import { useState } from "react";
import { Minus, Plus, ShoppingCart } from "lucide-react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiClient, type CartResult } from "@/lib/api";
import { emitCartChange } from "@/lib/cart-events";

/** Quantity stepper + add-to-cart control used in the product buy box. */
export function AddToCart({ productId, stock }: { productId: string; stock: number }) {
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    if (busy || stock <= 0) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const data = await apiClient<{ cart: CartResult }>("/api/v1/cart/items", {
        method: "POST",
        body: JSON.stringify({ productId, quantity: qty }),
      });
      emitCartChange(data.cart);
      setMessage(`Added ${qty} to cart.`);
      toast.success("Added to cart", { description: `${qty} item${qty === 1 ? "" : "s"} added — your cart badge is updated.` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not add to cart";
      setError(msg);
      toast.error("Could not add to cart", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  const max = Math.max(stock, 1);
  const authIssue = !!error && /login|sign in|unauthor|authent/i.test(error);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void add();
      }}
      className="flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-stretch gap-3">
        <div className="flex h-12 items-center rounded-[var(--radius-control)] border border-border-strong bg-surface-1">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1 || busy}
            aria-label="Decrease quantity"
            className="grid h-full w-11 place-items-center rounded-l-[var(--radius-control)] text-foreground transition-colors hover:bg-accent disabled:opacity-40"
          >
            <Minus className="size-4" aria-hidden="true" />
          </button>
          <label htmlFor={`qty-${productId}`} className="sr-only">
            Quantity
          </label>
          <input
            id={`qty-${productId}`}
            type="number"
            inputMode="numeric"
            name="quantity"
            min={1}
            max={max}
            value={qty}
            onChange={(e) => setQty(Math.max(1, Math.min(max, Number(e.target.value) || 1)))}
            className="h-full w-12 border-x border-border bg-transparent text-center font-mono text-base font-semibold outline-none focus-visible:shadow-[inset_0_-2px_0_0_var(--primary)] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <button
            type="button"
            onClick={() => setQty((q) => Math.min(max, q + 1))}
            disabled={qty >= max || busy}
            aria-label="Increase quantity"
            className="grid h-full w-11 place-items-center rounded-r-[var(--radius-control)] text-foreground transition-colors hover:bg-accent disabled:opacity-40"
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        </div>
        <Button type="submit" size="lg" disabled={busy || stock === 0} className="h-12 min-w-[190px] flex-1">
          <ShoppingCart aria-hidden="true" />
          {busy ? "Adding…" : stock === 0 ? "Out of stock" : "Add to cart"}
        </Button>
      </div>
      <div aria-live="polite" className="min-h-5 text-sm">
        {message ? (
          <p className="font-medium text-success">
            {message}{" "}
            <Link href="/cart" className="font-semibold underline underline-offset-4">
              View cart
            </Link>
          </p>
        ) : null}
        {error ? (
          <p className="font-medium text-destructive">
            {error}{" "}
            {authIssue ? (
              <Link href="/login" className="font-semibold underline underline-offset-4">
                Sign in
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>
    </form>
  );
}
