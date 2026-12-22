import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";

import type { ProductListItem } from "@/lib/api";
import { formatBDT } from "@/lib/format";

export function ProductCard({ product }: { product: ProductListItem }) {
  const image = product.image_urls?.[0];
  return (
    <Link
      href={`/products/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm transition hover:shadow-md"
    >
      <div className="relative aspect-[4/3] w-full bg-muted">
        {image ? (
          <Image
            src={image}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover group-hover:scale-[1.02] transition-transform"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-muted-foreground">
            No image yet
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          {product.brand ?? product.category_name}
        </p>
        <h3 className="line-clamp-2 text-sm font-medium leading-snug">{product.name}</h3>
        <p className="mt-auto flex items-center gap-1 pt-2 text-xs text-muted-foreground">
          <Star className="size-3.5 fill-amber-400 text-amber-400" />
          {Number(product.rating_avg).toFixed(1)} ({product.rating_count})
          <span className="ml-2">{product.stock > 0 ? "In stock" : "Out of stock"}</span>
        </p>
        <p className="text-base font-bold">{formatBDT(product.price)}</p>
      </div>
    </Link>
  );
}
