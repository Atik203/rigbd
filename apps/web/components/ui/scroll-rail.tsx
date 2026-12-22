"use client";

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

interface ScrollRailProps {
  children: ReactNode;
  label: string;
  className?: string;
  itemClassName?: string;
}

/** Horizontal scroll-snap rail with keyboard-scrollable region and page arrows. */
export function ScrollRail({ children, label, className, itemClassName }: ScrollRailProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const update = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, [update]);

  function page(direction: 1 | -1) {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(el.clientWidth * 0.8, 280), behavior: "smooth" });
  }

  return (
    <div className={cn("relative", className)}>
      <div
        ref={trackRef}
        role="region"
        aria-label={label}
        tabIndex={0}
        className="scrollbar-thin -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-3 outline-offset-4 sm:gap-4"
      >
        {Children.toArray(children).map((child, i) => (
          <div key={i} className={cn("shrink-0 snap-start", itemClassName)}>
            {child}
          </div>
        ))}
      </div>
      <div className="mt-1 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => page(-1)}
          disabled={!canLeft}
          aria-label={`Scroll ${label} left`}
          className="grid size-9 place-items-center rounded-full border border-border bg-surface-1 text-foreground transition-colors hover:border-border-strong disabled:opacity-40"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => page(1)}
          disabled={!canRight}
          aria-label={`Scroll ${label} right`}
          className="grid size-9 place-items-center rounded-full border border-border bg-surface-1 text-foreground transition-colors hover:border-border-strong disabled:opacity-40"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
