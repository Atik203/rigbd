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
      className="group flex flex-col overflow-hidden rounded-[var(--radius)] border border-border bg-card text-card-foreground transition-colors duration-150 hover:border-primary"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-border bg-white">
        <ProductImage
          src={image}
          alt={product.name}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-contain p-3 transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="tag text-primary">{product.brand ?? "Unbranded"}</span>
          <span className={product.stock > 0 ? "tag text-success" : "tag text-destructive"}>
            {product.stock > 0 ? "In stock" : "Out of stock"}
          </span>
        </div>
        <h3 className="line-clamp-2 text-[0.95rem] font-medium leading-snug">{product.name}</h3>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <p className="tabular font-mono text-lg font-bold leading-none">{formatBDT(product.price)}</p>
          <p className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <Star className="size-3.5 fill-primary text-primary" aria-hidden="true" />
            <span className="tabular font-mono text-sm font-semibold text-foreground">{Number(product.rating_avg).toFixed(1)}</span>
            <span className="tabular">({product.rating_count})</span>
          </p>
        </div>
      </div>
    </Link>
  );
}
