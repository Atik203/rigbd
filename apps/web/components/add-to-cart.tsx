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
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          Qty
          <input
            type="number"
            min={1}
            max={Math.max(stock, 1)}
            value={qty}
            onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
            className="w-16 rounded-md border bg-background px-2 py-1.5"
          />
        </label>
        <Button size="lg" onClick={add} disabled={busy || stock === 0}>
          {busy ? "Adding…" : "Add to cart"}
        </Button>
        <Link href="/cart" className="text-sm underline">
          View cart
        </Link>
      </div>
      {message ? <p className="text-sm text-emerald-600">{message}</p> : null}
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
  );
}
