"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ProductImage } from "@/components/product-image";
import { formatBDT } from "@/lib/format";

export interface ViewedSnapshot {
  slug: string;
  name: string;
  brand: string | null;
  price: string;
  image: string | null;
  category: string;
}

const STORAGE_KEY = "rigbd:recently-viewed";

/** Remembers visited products in localStorage and shows up to four previous ones. */
export function RecentlyViewed({ current }: { current: ViewedSnapshot }) {
  const [items, setItems] = useState<ViewedSnapshot[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const stored = raw ? (JSON.parse(raw) as ViewedSnapshot[]) : [];
        const previous = Array.isArray(stored)
          ? stored.filter((item) => item && typeof item.slug === "string" && item.slug !== current.slug)
          : [];
        setItems(previous.slice(0, 4));
        const next = [current, ...previous].slice(0, 8);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // storage unavailable — recently viewed is optional
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [current]);

  if (items.length === 0) return null;

  return (
    <section className="container-page pt-12 sm:pt-16" aria-labelledby="recently-viewed-title">
      <h2 id="recently-viewed-title" className="font-display text-2xl leading-none sm:text-3xl">
        Recently viewed
      </h2>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((item) => (
          <li key={item.slug}>
            <Link
              href={`/products/${item.slug}`}
              prefetch={false}
              className="group flex items-center gap-3 rounded-[var(--radius-card)] border border-border bg-surface-1 p-3 transition-colors hover:border-primary"
            >
              <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-media-stage">
                <ProductImage src={item.image} alt={item.name} sizes="64px" className="object-contain p-1.5" compact />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:text-primary-ink">
                  {item.name}
                </span>
                <span className="price mt-1 block text-sm">{formatBDT(item.price)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
