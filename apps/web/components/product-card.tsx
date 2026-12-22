import Link from "next/link";

import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Price } from "@/components/ui/price";
import { RatingStars } from "@/components/ui/rating-stars";
import type { ProductListItem } from "@/lib/api";
import { formatDhakaDate, getOffer } from "@/lib/offers";
import { cn } from "@/lib/utils";

interface ProductCardProps {
  product: ProductListItem;
  priority?: boolean;
  className?: string;
}

/** Storefront product tile: lightbox image, live offer badges, price, rating. */
export function ProductCard({ product, priority = false, className }: ProductCardProps) {
  const offer = getOffer(product.price, product.compare_at_price, product.deal_ends_at);
  const out = product.stock <= 0;
  const low = product.stock > 0 && product.stock <= 5;
  const rating = Number(product.rating_avg);
  const image = product.image_urls?.[0];

  return (
    <Link
      href={`/products/${product.slug}`}
      className={cn(
        "group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-card text-card-foreground transition-[border-color,box-shadow] duration-200 hover:border-primary/70 focus-visible:border-primary",
        className,
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-border bg-media-stage">
        <ProductImage
          src={image}
          alt={product.name}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px"
          className="object-contain p-3.5 transition-transform duration-300 group-hover:scale-[1.035]"
          priority={priority}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <span>
            {offer.onSale ? (
              <Badge tone="sale" variant="solid">
                -{offer.discountPct}%
              </Badge>
            ) : null}
          </span>
          <span>
            {out ? (
              <Badge tone="neutral" variant="solid">
                Out of stock
              </Badge>
            ) : low ? (
              <Badge tone="warning" variant="soft">
                Only {product.stock} left
              </Badge>
            ) : null}
          </span>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-mono text-xs font-semibold text-primary-ink">
            {product.brand ?? product.category_name}
          </span>
          {product.rating_count > 0 ? (
            <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
              <RatingStars value={rating} size="xs" />
              <span className="tabular font-mono text-xs font-semibold text-foreground">{rating.toFixed(1)}</span>
              <span className="tabular font-mono text-xs">({product.rating_count})</span>
            </span>
          ) : null}
        </div>
        <h3 className="line-clamp-2 text-[0.9375rem] font-medium leading-snug text-foreground">{product.name}</h3>
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2 gap-y-1 pt-2">
          <Price value={product.price} compareAt={product.compare_at_price} endsAt={product.deal_ends_at} size="md" />
        </div>
        {offer.onSale && offer.endsAt ? (
          <p className="text-[11px] font-semibold text-sale">Offer ends {formatDhakaDate(offer.endsAt)}</p>
        ) : null}
      </div>
    </Link>
  );
}
