"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";

export function AddToCart({ productId, stock }: { productId: string; stock: number }) {
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await apiClient("/api/v1/cart/items", {
        method: "POST",
        body: JSON.stringify({ productId, quantity: qty }),
      });
      setMessage("Added to cart.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add to cart");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && stock > 0) void add();
        }}
        className="flex flex-wrap items-center gap-3"
      >
        <label className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          Qty
          <input
            type="number"
            inputMode="numeric"
            name="quantity"
            min={1}
            max={Math.max(stock, 1)}
            value={qty}
            onChange={(e) => setQty(Math.max(1, Math.min(Math.max(stock, 1), Number(e.target.value) || 1)))}
            className="field tabular w-16 text-center font-mono"
          />
        </label>
        <Button type="submit" size="lg" disabled={busy || stock === 0} className="hard-shadow-sm">
          {busy ? "Adding…" : stock === 0 ? "Out of stock" : "Add to cart"}
        </Button>
        <Link href="/cart" className="font-mono text-[11px] uppercase tracking-wider underline underline-offset-4 hover:text-primary">
          View cart
        </Link>
      </form>
      <div aria-live="polite">
        {message ? (
          <p className="text-sm text-success">
            {message}{" "}
            <Link href="/cart" className="underline">
              Open cart →
            </Link>
          </p>
        ) : null}
        {error ? (
          <p className="text-sm text-destructive">
            {error}{" "}
            {error.toLowerCase().includes("login") ? (
              <Link href="/login" className="underline">
                Sign in
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>
    </div>
  );
}
