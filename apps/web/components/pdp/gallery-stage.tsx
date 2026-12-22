"use client";

import { useEffect, useRef, useState } from "react";
import { ZoomIn } from "lucide-react";

import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import type { OfferInfo } from "@/lib/offers";
import { cn } from "@/lib/utils";

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/**
 * Product lightbox gallery: white stage on a board-green frame, hover zoom on
 * fine pointers, a pin-zoom button for touch/keyboard, badges and thumbnails.
 */
export function GalleryStage({
  images,
  name,
  stock,
  offer,
}: {
  images: string[];
  name: string;
  stock: number;
  offer: OfferInfo;
}) {
  const list = images.filter(Boolean);
  const [active, setActive] = useState(0);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const stageRef = useRef<HTMLDivElement>(null);

  const src = list[active] ?? null;
  const failed = !src || failedSrc === src;
  const zoomed = !failed && (pinned || hovering);

  // Escape releases a pinned zoom.
  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPinned(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [pinned]);

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    if (failed) return;
    if (e.pointerType === "touch" && !pinned) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    setOrigin({
      x: clampPct(((e.clientX - rect.left) / rect.width) * 100),
      y: clampPct(((e.clientY - rect.top) / rect.height) * 100),
    });
  }

  function selectImage(index: number) {
    setActive(index);
    setPinned(false);
    setHovering(false);
    setFailedSrc(null);
    setOrigin({ x: 50, y: 50 });
  }

  const out = stock <= 0;
  const low = stock > 0 && stock <= 5;

  return (
    <div className="min-w-0">
      <div className="rounded-[var(--radius-panel)] border border-border bg-board p-2 sm:p-3">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-card)] bg-media-stage">
          <div
            ref={stageRef}
            onPointerMove={handleMove}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse" && !failed) setHovering(true);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setHovering(false);
            }}
            className={cn(
              "relative h-full w-full overflow-hidden",
              !failed && (pinned ? "cursor-zoom-out touch-none" : "cursor-zoom-in"),
            )}
          >
            <div
              className="absolute inset-0 transition-transform duration-150 ease-out"
              style={{ transformOrigin: `${origin.x}% ${origin.y}%`, transform: zoomed ? "scale(2.05)" : "scale(1)" }}
            >
              <ProductImage
                key={src ?? "fallback"}
                src={src}
                alt={name}
                sizes="(max-width: 1024px) 100vw, 58vw"
                priority
                className="object-contain p-5 sm:p-8"
                onError={() => setFailedSrc(src)}
              />
            </div>
          </div>

          <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-1.5">
            {offer.onSale ? (
              <Badge tone="sale" variant="solid">
                -{offer.discountPct}%
              </Badge>
            ) : null}
          </div>
          <div className="pointer-events-none absolute right-3 top-3 z-10 flex items-center gap-1.5">
            {out ? (
              <Badge tone="neutral" variant="solid">
                Out of stock
              </Badge>
            ) : low ? (
              <Badge tone="warning" variant="soft">
                Only {stock} left
              </Badge>
            ) : (
              <Badge tone="success" variant="soft" dot>
                In stock
              </Badge>
            )}
          </div>

          {!failed ? (
            <>
              <span className="pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded-[var(--radius-chip)] bg-black/55 px-2 py-1 text-[11px] font-medium text-white sm:inline">
                {pinned ? "Move pointer to pan" : "Hover photo to zoom"}
              </span>
              <button
                type="button"
                onClick={() => setPinned((v) => !v)}
                aria-pressed={pinned}
                aria-label={pinned ? "Turn off pinned zoom" : "Pin zoom on the product photo"}
                className="absolute bottom-3 right-3 z-10 inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-control)] border border-border-strong bg-surface-1/95 px-3 text-xs font-semibold text-foreground shadow-sm hover:bg-accent"
              >
                <ZoomIn className="size-4" aria-hidden="true" />
                {pinned ? "Zoom off" : "Zoom"}
              </button>
            </>
          ) : null}
        </div>
      </div>

      {list.length > 1 ? (
        <div className="scrollbar-thin mt-3 flex gap-2 overflow-x-auto pb-1">
          {list.map((img, i) => (
            <button
              key={`${img}-${i}`}
              type="button"
              onClick={() => selectImage(i)}
              aria-label={`Show photo ${i + 1} of ${list.length}`}
              aria-current={i === active}
              className={cn(
                "relative h-16 w-20 shrink-0 overflow-hidden rounded-[var(--radius-control)] border bg-media-stage",
                i === active ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-border-strong",
              )}
            >
              <ProductImage src={img} alt="" sizes="80px" compact />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
