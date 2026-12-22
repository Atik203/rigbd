import Link from "next/link";
import { Star } from "lucide-react";

import { ProductImage } from "@/components/product-image";
import type { ProductListItem } from "@/lib/api";
import { formatBDT } from "@/lib/format";

export function ProductCard({ product }: { product: ProductListItem }) {
  const image = product.image_urls?.[0];
  return (
    <Link
      href={`/products/${product.slug}`}
      className="hover-lift group flex flex-col overflow-hidden rounded-[var(--radius)] border border-foreground/25 bg-card text-card-foreground"
    >
      <div className="flex items-center justify-between border-b border-foreground/15 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
        <span className="truncate">{product.category_name}</span>
        <span className={product.stock > 0 ? "text-success" : "text-destructive"}>
          {product.stock > 0 ? "In stock" : "Out of stock"}
        </span>
      </div>
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-white">
        <ProductImage
          src={image}
          alt={product.name}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-contain p-3 transition-transform duration-300 group-hover:scale-[1.04]"
        />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
          {product.brand ?? "Unbranded"}
        </p>
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{product.name}</h3>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <p className="tabular font-mono text-base font-bold leading-none">{formatBDT(product.price)}</p>
          <p className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <Star className="size-3.5 fill-primary text-primary" aria-hidden="true" />
            <span className="tabular">{Number(product.rating_avg).toFixed(1)}</span>
            <span className="tabular">({product.rating_count})</span>
          </p>
        </div>
      </div>
    </Link>
  );
}
