"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ShoppingCart } from "lucide-react";

import { onCartChange } from "@/lib/cart-events";
import { cn } from "@/lib/utils";

/** Header cart link with a live item-count badge (synced via cart events). */
export function CartButton({ initialCount }: { initialCount: number }) {
  // The header remounts this component (keyed by the server count) when the
  // server-rendered cart total changes; live adds update via cart events.
  const [count, setCount] = useState(initialCount);
  const [bump, setBump] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const off = onCartChange((next) => {
      setCount((prev) => {
        if (next > prev) {
          setBump(true);
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => setBump(false), 260);
        }
        return next;
      });
    });
    return () => {
      off();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const label = `Cart, ${count} item${count === 1 ? "" : "s"}`;

  return (
    <Link
      href="/cart"
      aria-label={label}
      className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] px-2 text-chrome-fg transition-colors hover:bg-white/10"
    >
      <span className="relative inline-flex">
        <ShoppingCart className="size-5" aria-hidden="true" />
        {count > 0 ? (
          <span
            aria-hidden="true"
            className={cn(
              "absolute -right-2.5 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-chrome-accent px-1 font-mono text-[11px] font-bold leading-none text-[#1b1202] transition-transform duration-150",
              bump && "scale-125",
            )}
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </span>
      <span className="hidden text-sm font-semibold lg:inline" aria-hidden="true">
        Cart
      </span>
    </Link>
  );
}
