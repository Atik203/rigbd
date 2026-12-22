import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

/** Five-star rating with fractional fill; label carries the numeric value. */
export function RatingStars({
  value,
  size = "sm",
  className,
  label,
}: {
  value: number;
  size?: "xs" | "sm" | "md";
  className?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(5, Number.isFinite(value) ? value : 0));
  const pct = (clamped / 5) * 100;
  const dim = size === "md" ? "size-[18px]" : size === "xs" ? "size-3" : "size-3.5";
  return (
    <span
      className={cn("relative inline-flex shrink-0 align-middle", className)}
      role="img"
      aria-label={label ?? `${clamped.toFixed(1)} out of 5 stars`}
    >
      <span className="flex text-muted-foreground/35" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <Star key={i} className={cn(dim, "shrink-0 fill-current")} />
        ))}
      </span>
      <span className="absolute inset-y-0 left-0 flex overflow-hidden" style={{ width: `${pct}%` }} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <Star key={i} className={cn(dim, "shrink-0 fill-copper text-copper")} />
        ))}
      </span>
    </span>
  );
}
