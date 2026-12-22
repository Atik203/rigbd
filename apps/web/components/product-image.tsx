"use client";

import Image from "next/image";
import { useState } from "react";

interface ProductImageProps {
  src?: string | null;
  alt: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
  label?: string;
  /** Small thumbnails: show only the mark, no text label. */
  compact?: boolean;
}

/**
 * next/image wrapper with a graceful fallback when the external demo image is
 * unavailable (hotlink-protected, 404). Falls back to a branded plate instead
 * of a broken-image icon; resets automatically if the src changes.
 */
export function ProductImage({
  src,
  alt,
  sizes = "100vw",
  priority = false,
  className = "object-contain",
  label = "No image",
  compact = false,
}: ProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !src || failedSrc === src;

  if (failed) {
    return (
      <div
        className="flex h-full w-full flex-col items-center justify-center gap-1 bg-muted text-muted-foreground"
        role="img"
        aria-label={`${alt} — ${label}`}
      >
        <span aria-hidden="true" className={compact ? "font-display text-base leading-none opacity-40" : "font-display text-2xl leading-none opacity-35"}>
          RB
        </span>
        {compact ? null : (
          <span aria-hidden="true" className="px-1 text-center font-mono text-[9px] uppercase tracking-[0.14em]">
            {label}
          </span>
        )}
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={400}
      height={300}
      sizes={sizes}
      priority={priority}
      // Explicit width/height attributes (avoids CLS audit flags); the wrapper
      // provides the real box via aspect ratio / fixed thumbnail sizes.
      className={`absolute inset-0 h-full w-full ${className}`}
      onError={() => setFailedSrc(src)}
    />
  );
}
