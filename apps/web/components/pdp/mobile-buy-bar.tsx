"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Check, ShoppingCart } from "lucide-react";

import { Price } from "@/components/ui/price";
import { apiClient, type CartResult } from "@/lib/api";
import { emitCartChange } from "@/lib/cart-events";
import { cn } from "@/lib/utils";

/** Fixed bottom buy bar on mobile, revealed once the buy box scrolls out of view. */
export function MobileBuyBar({
  productId,
  stock,
  price,
  compareAt,
  endsAt,
}: {
  productId: string;
  stock: number;
  price: string | number;
  compareAt?: string | number | null;
  endsAt?: string | null;
}) {
  const pathname = usePathname();
  const [shown, setShown] = useState(false);
  const [status, setStatus] = useState<"idle" | "busy" | "added" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const buy = document.getElementById("buy");
    if (!buy) return;
    const observer = new IntersectionObserver(
      ([entry]) => setShown(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      { threshold: 0 },
    );
    observer.observe(buy);
    return () => observer.disconnect();
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  async function add() {
    if (status === "busy" || stock <= 0) return;
    setStatus("busy");
    setError(null);
    try {
      const data = await apiClient<{ cart: CartResult }>("/api/v1/cart/items", {
        method: "POST",
        body: JSON.stringify({ productId, quantity: 1 }),
      });
      emitCartChange(data.cart);
      setStatus("added");
      timerRef.current = setTimeout(() => setStatus("idle"), 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add to cart");
      setStatus("error");
    }
  }

  const authIssue = status === "error" && !!error && /login|sign in|unauthor|authent/i.test(error);

  return (
    <div
      inert={!shown}
      aria-hidden={!shown}
      className={cn(
        "no-print fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface-1/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-14px_30px_-26px_rgba(0,0,0,0.6)] backdrop-blur transition-transform duration-200 lg:hidden",
        shown ? "translate-y-0" : "pointer-events-none translate-y-full",
      )}
    >
      {error ? (
        <p
          role="alert"
          className="absolute inset-x-4 -top-11 rounded-[var(--radius-control)] bg-destructive px-3 py-2 text-xs font-medium text-destructive-foreground"
        >
          {error}{" "}
          {authIssue ? (
            <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="font-bold underline underline-offset-2">
              Sign in
            </Link>
          ) : null}
        </p>
      ) : null}
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <Price value={price} compareAt={compareAt} endsAt={endsAt} size="sm" showCompare={false} />
          {compareAt ? <p className="mt-0.5 text-[11px] font-medium text-sale">Limited-time offer</p> : null}
        </div>
        <button
          type="button"
          onClick={add}
          disabled={status === "busy" || stock <= 0}
          className="inline-flex h-11 min-w-[142px] items-center justify-center gap-2 rounded-[var(--radius-control)] bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-50"
        >
          {status === "busy" ? (
            "Adding…"
          ) : status === "added" ? (
            <>
              <Check className="size-4" aria-hidden="true" /> Added
            </>
          ) : stock <= 0 ? (
            "Out of stock"
          ) : (
            <>
              <ShoppingCart className="size-4" aria-hidden="true" /> Add to cart
            </>
          )}
        </button>
      </div>
      <span aria-live="polite" className="sr-only">
        {status === "added" ? "Added to cart." : ""}
      </span>
    </div>
  );
}
