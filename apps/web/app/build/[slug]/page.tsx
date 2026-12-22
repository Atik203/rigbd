import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductImage } from "@/components/product-image";
import { apiServer, type BuildView } from "@/lib/api";
import { formatBDT } from "@/lib/format";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { build } = await apiServer<{ build: BuildView }>(`/api/v1/builds/${slug}`);
    return { title: `${build.title ?? "Shared build"} — RigBd`, description: `Shared PC build totaling ${formatBDT(build.total_price)}.` };
  } catch {
    return { title: "Shared build — RigBd" };
  }
}

export default async function PublicBuildPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let build: BuildView | null = null;
  try {
    build = (await apiServer<{ build: BuildView }>(`/api/v1/builds/${slug}`)).build;
  } catch {
    notFound();
  }
  if (!build) notFound();
  const b = build!;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <p className="text-sm text-muted-foreground">Shared RigBd build</p>
      <h1 className="mt-1 font-display text-4xl tracking-tight">{b.title ?? "CUSTOM PC BUILD"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Total {formatBDT(b.total_price)} · RigCheck verified · Demo prices are illustrative
      </p>
      {b.warnings?.length ? <p className="mt-2 text-sm text-warning">{b.warnings.join(" · ")}</p> : null}

      <div className="mt-6 flex flex-col gap-3">
        {b.items.map((item) => (
          <div key={item.id} className="flex items-start gap-3 rounded-[var(--radius)] border p-3">
            <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-[var(--radius)] border border-foreground/15 bg-white">
              <ProductImage src={item.image_urls?.[0]} alt={item.product_name} sizes="80px" className="object-contain p-1" compact />
            </div>
            <div className="flex-1">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{item.category_name}</p>
              <Link href={`/products/${item.product_slug}`} className="font-medium hover:underline">
                {item.product_name}
              </Link>
              {item.reason ? <p className="text-xs text-muted-foreground">{item.reason}</p> : null}
            </div>
            <p className="font-semibold">{formatBDT(item.price_snapshot)}</p>
          </div>
        ))}
      </div>

      <p className="mt-8 text-sm text-muted-foreground">
        Want your own? <Link href="/build-advisor" className="underline">Open the Build Advisor</Link>
      </p>
    </main>
  );
}
