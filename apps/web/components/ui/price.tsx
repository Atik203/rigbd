import { formatBDT } from "@/lib/format";
import { getOffer } from "@/lib/offers";
import { cn } from "@/lib/utils";

const SIZES = {
  xs: "text-base",
  sm: "text-lg",
  md: "text-[1.3rem]",
  lg: "text-3xl",
  xl: "text-[2.5rem]",
} as const;

interface PriceProps {
  value: string | number;
  compareAt?: string | number | null;
  endsAt?: string | null;
  size?: keyof typeof SIZES;
  showCompare?: boolean;
  showSave?: boolean;
  className?: string;
  compareClassName?: string;
}

/** Price with optional live-deal compare-at price and savings. */
export function Price({
  value,
  compareAt,
  endsAt,
  size = "md",
  showCompare = true,
  showSave = false,
  className,
  compareClassName,
}: PriceProps) {
  const offer = getOffer(value, compareAt, endsAt);
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      <span className={cn("price", SIZES[size], offer.onSale && "text-sale")}>{formatBDT(offer.price)}</span>
      {offer.onSale && showCompare && offer.compareAt !== null ? (
        <span
          className={cn(
            "price text-[0.8em] font-semibold text-muted-foreground line-through decoration-1",
            compareClassName,
          )}
        >
          {formatBDT(offer.compareAt)}
        </span>
      ) : null}
      {offer.onSale && showSave ? (
        <span className="text-xs font-semibold text-sale">Save {formatBDT(offer.savings)}</span>
      ) : null}
    </span>
  );
}
