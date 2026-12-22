"use client";

import Image from "next/image";
import { useState } from "react";

import { ChipMark } from "@/components/chip-mark";

interface ProductImageProps {
  src?: string | null;
  alt: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
  /** Compact fallback (thumbnails): mark only, no label. */
  compact?: boolean;
  /** Notified when an image fails so parents can disable zoom etc. */
  onError?: () => void;
}

/**
 * next/image wrapper for product photos with a deliberate silkscreen fallback
 * when a hotlinked reference image is unavailable (403/404). Resets if src changes.
 */
export function ProductImage({
  src,
  alt,
  sizes = "100vw",
  priority = false,
  className = "object-contain",
  compact = false,
  onError,
}: ProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !src || failedSrc === src;

  if (failed) {
    return (
      <div
        className={
          compact
            ? "flex h-full w-full items-center justify-center bg-[#e9efe9]"
            : "flex h-full w-full flex-col items-center justify-center gap-2 bg-[#e9efe9] px-4 text-center"
        }
        role="img"
        aria-label={`${alt} — photo unavailable`}
      >
        <ChipMark className={compact ? "h-5 w-5 opacity-50" : "h-9 w-9 opacity-55"} />
        {compact ? null : (
          <span className="line-clamp-2 max-w-[85%] text-[11px] font-medium leading-snug text-[#3f564b]">{alt}</span>
        )}
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={640}
      height={480}
      sizes={sizes}
      priority={priority}
      className={`absolute inset-0 h-full w-full ${className}`}
      onError={() => {
        setFailedSrc(src);
        onError?.();
      }}
    />
  );
}
