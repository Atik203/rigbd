"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, LoaderCircle, ShoppingCart } from "lucide-react";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient, getSession, type BuildView, type CartResult, type SessionUser } from "@/lib/api";
import { emitCartChange } from "@/lib/cart-events";
import { cn } from "@/lib/utils";

interface AddBuildToCartProps {
  buildId: string;
  buildSlug: string;
  ownerId: string | null;
  canOrder: boolean;
  blockedReason?: string | null;
  className?: string;
}

/**
 * Public build-page CTA:
 * - guest → sign in (returns to this build),
 * - owner → add the build to cart,
 * - another signed-in visitor → duplicate ("remix") into their account, then add to cart.
 */
export function AddBuildToCart({ buildId, buildSlug, ownerId, canOrder, blockedReason, className }: AddBuildToCartProps) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSession().then((u) => {
      if (!cancelled) setUser(u);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const isOwner = Boolean(user && ownerId && user.id === ownerId);
  const next = `/build/${buildSlug}`;

  async function add() {
    if (!user || busy || !canOrder) return;
    setBusy(true);
    setError(null);
    try {
      let targetId = buildId;
      if (!isOwner) {
        const copy = await apiClient<{ build: BuildView }>(`/api/v1/builds/${buildId}/duplicate`, { method: "POST" });
        targetId = copy.build.id;
      }
      const data = await apiClient<{ cart: CartResult }>(`/api/v1/builds/${targetId}/add-to-cart`, { method: "POST" });
      emitCartChange(data.cart);
      setDone(true);
      toast.success(isOwner ? "Added to cart" : "Build copied & added to cart", {
        description: "Every part from this build is now in your cart.",
        action: { label: "View cart", onClick: () => router.push("/cart") },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not add this build to your cart.";
      setError(msg);
      toast.error("Could not add to cart", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  if (!canOrder) {
    return (
      <div className={className}>
        <Button size="lg" disabled className="w-full">
          <ShoppingCart aria-hidden="true" /> Add all to cart
        </Button>
        {blockedReason ? <p className="mt-1.5 text-xs leading-relaxed text-destructive">{blockedReason}</p> : null}
      </div>
    );
  }

  if (user === undefined) {
    return (
      <Button size="lg" disabled className="w-full">
        <LoaderCircle className="animate-spin" aria-hidden="true" /> Checking sign-in…
      </Button>
    );
  }

  if (user === null) {
    return (
      <div className={className}>
        <Link href={`/login?next=${encodeURIComponent(next)}`} className={cn(buttonVariants({ size: "lg" }), "w-full")}>
          <ShoppingCart aria-hidden="true" /> Sign in to add all to cart
        </Link>
        <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
          New to RigBd?{" "}
          <Link href="/register" className="underline underline-offset-2">
            Create an account
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className={className}>
      <Button size="lg" onClick={() => void add()} disabled={busy || done} className="w-full">
        {busy ? (
          <LoaderCircle className="animate-spin" aria-hidden="true" />
        ) : done ? (
          <CheckCircle2 aria-hidden="true" />
        ) : (
          <ShoppingCart aria-hidden="true" />
        )}
        {busy ? (isOwner ? "Adding every part…" : "Copying & adding…") : done ? "Added to cart" : isOwner ? "Add all to cart" : "Remix & add all to cart"}
      </Button>
      {done ? (
        <p role="status" className="mt-2 rounded-[var(--radius-control)] border border-success/50 bg-success/10 px-3 py-2 text-center text-xs">
          Every part from this build is in your cart.{" "}
          <Link href="/cart" className="font-semibold text-primary-ink underline underline-offset-4">
            View cart
          </Link>
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 rounded-[var(--radius-control)] border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {!isOwner && !done ? (
        <p className="mt-1.5 text-center text-[11px] leading-relaxed text-muted-foreground">
          Saves a copy of this build to your account and puts every part in your cart.
        </p>
      ) : null}
    </div>
  );
}
