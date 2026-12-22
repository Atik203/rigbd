import Link from "next/link";

import { formatBDT } from "@/lib/format";
import type { ProductDetail, ProductListItem } from "@/lib/api";
import { formatSpecValue, specLabel } from "@/lib/pdp/specs";

function hasValue(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/**
 * Side-by-side comparison of this product with up to 3 peers from the same
 * department, limited to specs that at least one column actually lists.
 */
export function CompareTable({ product, peers }: { product: ProductDetail; peers: ProductListItem[] }) {
  if (peers.length === 0) return null;
  const category = product.category_slug;
  const current = product.specs ?? {};

  const keys: string[] = [];
  const pushKey = (key: string) => {
    if (!keys.includes(key) && keys.length < 12) keys.push(key);
  };
  Object.keys(current).forEach((key) => {
    if (hasValue(current[key])) pushKey(key);
  });
  peers.forEach((peer) => {
    Object.entries(peer.specs ?? {}).forEach(([key, value]) => {
      if (hasValue(value)) pushKey(key);
    });
  });
  if (keys.length === 0) return null;

  return (
    <div className="scrollbar-thin overflow-x-auto rounded-[var(--radius-panel)] border border-border bg-surface-1">
      <table className="w-full min-w-[760px] border-collapse text-left text-sm">
        <caption className="sr-only">Specification comparison with similar products</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="sticky left-0 z-10 w-40 bg-surface-1 px-4 py-3 text-xs font-semibold text-muted-foreground">
              Specification
            </th>
            <th scope="col" className="min-w-[190px] bg-primary-soft/50 px-4 py-3 align-top">
              <span className="block text-xs font-semibold text-primary-ink">This product</span>
              <span className="mt-1 line-clamp-2 block text-sm font-semibold leading-snug">{product.name}</span>
              <span className="price mt-1.5 block text-base">{formatBDT(product.price)}</span>
            </th>
            {peers.map((peer) => (
              <th key={peer.id} scope="col" className="min-w-[190px] px-4 py-3 align-top font-normal">
                <Link href={`/products/${peer.slug}`} prefetch={false} className="line-clamp-2 block text-sm font-medium leading-snug hover:text-primary-ink">
                  {peer.name}
                </Link>
                <span className="price mt-1.5 block text-base">{formatBDT(peer.price)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {keys.map((key) => (
            <tr key={key} className="border-b border-border last:border-0">
              <th scope="row" className="sticky left-0 z-10 bg-surface-1 px-4 py-3 text-sm font-medium text-muted-foreground">
                {specLabel(key, category)}
              </th>
              <td className="bg-primary-soft/30 px-4 py-3 font-medium">
                {hasValue(current[key]) ? formatSpecValue(key, current[key], category) : "—"}
              </td>
              {peers.map((peer) => {
                const value = peer.specs?.[key];
                return (
                  <td key={peer.id} className="px-4 py-3 text-foreground/90">
                    {hasValue(value) ? formatSpecValue(key, value, category) : "—"}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <th scope="row" className="sticky left-0 z-10 bg-surface-1 px-4 py-3 text-sm font-medium text-muted-foreground">
              Availability
            </th>
            <td className="bg-primary-soft/30 px-4 py-3 font-medium">{product.stock > 0 ? "In stock" : "Out of stock"}</td>
            {peers.map((peer) => (
              <td key={peer.id} className="px-4 py-3">
                {peer.stock > 0 ? "In stock" : "Out of stock"}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
