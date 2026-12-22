"use client";

import { useEffect, useState } from "react";

import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface SubNavItem {
  id: string;
  label: string;
}

/** Sticky in-page navigation for the product brochure with scroll-based active tracking. */
export function PdpSubNav({
  items,
  price,
  outOfStock,
}: {
  items: SubNavItem[];
  price: string | number;
  outOfStock: boolean;
}) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  const key = items.map((i) => i.id).join("|");

  useEffect(() => {
    const ids = key.split("|").filter(Boolean);
    let frame = 0;

    const pick = () => {
      const rootStyle = getComputedStyle(document.documentElement);
      const headerH = Number.parseFloat(rootStyle.getPropertyValue("--site-header-h")) || 116;
      const offset = headerH + 76;
      let current = ids[0] ?? "";
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= offset) current = id;
      }
      setActive((prev) => (prev === current ? prev : current));
    };

    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(pick);
    };

    // Defer the first calculation so state is not set synchronously inside the effect.
    frame = requestAnimationFrame(pick);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [key]);

  return (
    <div className="no-print sticky z-30 border-y border-border bg-background/95 backdrop-blur" style={{ top: "var(--site-header-h)" }}>
      <div className="container-page flex h-12 items-center gap-3">
        <nav aria-label="On this page" className="scrollbar-thin flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
          {items.map((item) => {
            const current = active === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={current ? "location" : undefined}
                className={cn(
                  "relative inline-flex h-12 shrink-0 items-center px-3 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:origin-left after:bg-primary after:transition-transform",
                  current
                    ? "text-primary-ink after:scale-x-100"
                    : "text-muted-foreground after:scale-x-0 hover:text-foreground hover:after:scale-x-100",
                )}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
        <div className="hidden shrink-0 items-center gap-3 lg:flex">
          <span className="price text-lg text-foreground">{formatBDT(price)}</span>
          <a
            href="#buy"
            className="inline-flex h-9 items-center rounded-[var(--radius-control)] bg-primary px-3.5 text-sm font-semibold text-primary-foreground hover:bg-[var(--primary-hover)]"
          >
            {outOfStock ? "Check availability" : "Add to cart"}
          </a>
        </div>
      </div>
    </div>
  );
}
