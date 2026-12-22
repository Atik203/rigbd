"use client";

import { useRef, useState } from "react";

import { ProductCard } from "@/components/product-card";
import type { ProductListItem } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface ProductTab {
  id: string;
  label: string;
  products: ProductListItem[];
}

/** Tabbed product grid (Top rated / New arrivals / Under ৳15,000). */
export function ProductTabs({ tabs }: { tabs: ProductTab[] }) {
  const visible = tabs.filter((t) => t.products.length > 0);
  const [active, setActive] = useState(visible[0]?.id ?? "");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  if (visible.length === 0) return null;
  const current = visible.find((t) => t.id === active) ?? visible[0];

  function move(direction: 1 | -1) {
    const idx = visible.findIndex((t) => t.id === current.id);
    const next = visible[(idx + direction + visible.length) % visible.length];
    setActive(next.id);
    const nextIndex = visible.findIndex((t) => t.id === next.id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div>
      <div role="tablist" aria-label="Popular products" className="flex flex-wrap gap-2">
        {visible.map((t, i) => {
          const selected = t.id === current.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`product-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`product-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(t.id)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  move(1);
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  move(-1);
                }
              }}
              className={cn(
                "h-10 rounded-[var(--radius-control)] border px-4 text-sm font-semibold transition-colors",
                selected
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-surface-1 text-foreground hover:border-border-strong",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`product-panel-${current.id}`}
        aria-labelledby={`product-tab-${current.id}`}
        className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5"
      >
        {current.products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </div>
  );
}
