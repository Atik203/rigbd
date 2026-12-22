"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Save, Trash2 } from "lucide-react";

import { AdminError, AdminLoading, AdminNotice, AdminPageHeader, AdminPanel, StatusPill } from "@/components/admin/ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { Price } from "@/components/ui/price";
import { apiClient } from "@/lib/api";
import type { AdminProduct } from "@/lib/admin-types";
import { discountPct, offerStatus } from "@/lib/admin-types";
import { dhakaInputToIso, formatDhakaDateTime, getOffer, toDhakaLocalInput } from "@/lib/offers";
import { cn } from "@/lib/utils";

const PRESETS = [
  { label: "3 days", days: 3 },
  { label: "7 days", days: 7 },
  { label: "14 days", days: 14 },
  { label: "30 days", days: 30 },
];

export function OfferForm({ productId }: { productId: string }) {
  const router = useRouter();
  const [product, setProduct] = useState<AdminProduct | null>(null);
  const [regular, setRegular] = useState("");
  const [sale, setSale] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [removeMode, setRemoveMode] = useState<"end" | "restore" | null>(null);
  const [removing, setRemoving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  function applyProduct(p: AdminProduct) {
    setProduct(p);
    setRegular(String(Math.round(Number(p.compare_at_price ?? p.price))));
    setSale(String(Math.round(Number(p.price))));
    setEndsAt(toDhakaLocalInput(p.deal_ends_at));
    setRemoveMode(null);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiClient<{ product: AdminProduct }>(`/api/v1/admin/products/${productId}`);
        if (!cancelled) {
          applyProduct(data.product);
          setLoadError(null);
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load product");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [productId, reloadKey]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    setError(null);
    setSaved(false);

    const regularNum = Number(regular);
    const saleNum = Number(sale);
    if (!Number.isFinite(regularNum) || regularNum <= 0 || !Number.isFinite(saleNum) || saleNum <= 0) {
      setError("Enter valid positive prices for both the regular and sale price.");
      return;
    }
    if (regularNum <= saleNum) {
      setError("The regular price must be higher than the sale price.");
      return;
    }
    const endsIso = endsAt ? dhakaInputToIso(endsAt) : null;
    if (endsAt && !endsIso) {
      setError("Enter a valid end date or leave it blank for no end date.");
      return;
    }
    if (endsIso && Date.parse(endsIso) <= Date.now()) {
      setError("The end date must be in the future. Leave it blank for an offer with no end date.");
      return;
    }

    setSaving(true);
    try {
      const data = await apiClient<{ product: AdminProduct }>(`/api/v1/admin/products/${product.id}`, {
        method: "PATCH",
        body: JSON.stringify({ price: saleNum, compareAtPrice: regularNum, dealEndsAt: endsIso }),
      });
      applyProduct(data.product);
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save offer");
    } finally {
      setSaving(false);
    }
  }

  async function removeOffer() {
    if (!product || !removeMode) return;
    setRemoving(true);
    setError(null);
    try {
      const body: Record<string, unknown> =
        removeMode === "restore"
          ? { price: Number(product.compare_at_price ?? product.price), compareAtPrice: null, dealEndsAt: null }
          : { compareAtPrice: null, dealEndsAt: null };
      const data = await apiClient<{ product: AdminProduct }>(`/api/v1/admin/products/${product.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      applyProduct(data.product);
      setSaved(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update product");
    } finally {
      setRemoving(false);
    }
  }

  if (loading) return <AdminLoading label="Loading product…" />;
  if (loadError || !product) {
    return (
      <>
        <AdminPageHeader title="Edit offer" />
        <AdminError message={loadError ?? "Product not found"} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
        <Link href="/admin/offers" className={cn(buttonVariants({ variant: "outline" }), "mt-4")}>
          Back to offers
        </Link>
      </>
    );
  }

  const regularNum = Number(regular);
  const saleNum = Number(sale);
  const endsIso = endsAt ? dhakaInputToIso(endsAt) : null;
  const previewOffer = getOffer(Number.isFinite(saleNum) ? saleNum : 0, Number.isFinite(regularNum) ? regularNum : null, endsIso);
  const currentStatus = offerStatus(product);
  const hasExistingOffer = Boolean(product.compare_at_price);
  const pct = discountPct(sale, regular);

  return (
    <>
      <AdminPageHeader
        title="Offer"
        description="An offer lowers the product's current price and shows the regular price struck through until the end date. When the offer ends, the discount disappears automatically."
      >
        <Link href="/admin/offers" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
          Back to offers
        </Link>
      </AdminPageHeader>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {error ? (
            <div role="alert" className="rounded-[var(--radius-card)] border border-destructive/40 bg-destructive-soft px-4 py-3 text-sm font-medium text-destructive">
              {error}
            </div>
          ) : null}
          {saved ? <AdminNotice>Offer saved. The storefront shows the new pricing on the next page load.</AdminNotice> : null}

          <AdminPanel className="flex items-center gap-3 p-4">
            <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-media-stage">
              {product.image_urls?.[0] ? (
                <Image src={product.image_urls[0]} alt="" fill unoptimized sizes="64px" className="object-contain p-1.5" />
              ) : null}
            </span>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm font-semibold leading-snug">{product.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {product.brand ?? "Unbranded"} · {product.category_name} · Sold by {product.seller_shop_name ?? "RigBd"}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono text-muted-foreground">Current price ৳{Number(product.price).toLocaleString("en-IN")}</span>
                <StatusPill tone={currentStatus === "live" ? "success" : currentStatus === "ended" ? "warning" : "neutral"}>
                  {currentStatus === "live" ? "offer live" : currentStatus === "ended" ? "offer ended" : "no offer"}
                </StatusPill>
              </div>
            </div>
            <Link href={`/products/${product.slug}`} target="_blank" className="hidden shrink-0 text-xs font-semibold text-primary-ink underline underline-offset-4 sm:block">
              View product
            </Link>
          </AdminPanel>

          <form onSubmit={submit}>
            <AdminPanel className="p-5">
              <h2 className="font-display text-xl leading-none">Pricing</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Regular price (was)
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">৳</span>
                    <input
                      type="number"
                      min={1}
                      step="1"
                      inputMode="numeric"
                      value={regular}
                      onChange={(e) => setRegular(e.target.value)}
                      className="field pl-7 font-mono"
                      required
                    />
                  </div>
                  <span className="mt-1 block text-[11px] font-normal text-muted-foreground">The original price shown struck through.</span>
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  Sale price (now)
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">৳</span>
                    <input
                      type="number"
                      min={1}
                      step="1"
                      inputMode="numeric"
                      value={sale}
                      onChange={(e) => setSale(e.target.value)}
                      className="field pl-7 font-mono"
                      required
                    />
                  </div>
                  <span className="mt-1 block text-[11px] font-normal text-muted-foreground">The price customers actually pay.</span>
                </label>
              </div>
              {pct > 0 ? (
                <p className="mt-3 text-sm font-medium text-sale">
                  Shoppers save ৳{(regularNum - saleNum).toLocaleString("en-IN")} ({pct}% off)
                </p>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">The regular price must be higher than the sale price to show a discount.</p>
              )}

              <h2 className="mt-6 font-display text-xl leading-none">Offer end date</h2>
              <p className="mt-1.5 text-xs text-muted-foreground">Optional. After this time (Asia/Dhaka, GMT+6) the discount badge and struck price disappear automatically.</p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => {
                      const when = new Date();
                      when.setDate(when.getDate() + preset.days);
                      setEndsAt(toDhakaLocalInput(when.toISOString()));
                    }}
                    className="h-8 rounded-[var(--radius-control)] border border-border bg-surface-1 px-2.5 text-xs font-semibold hover:border-border-strong"
                  >
                    +{preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setEndsAt("")}
                  className={cn(
                    "h-8 rounded-[var(--radius-control)] border px-2.5 text-xs font-semibold",
                    endsAt ? "border-border bg-surface-1 hover:border-border-strong" : "border-primary bg-primary-soft text-primary-ink",
                  )}
                >
                  No end date
                </button>
              </div>
              <div className="mt-3 max-w-xs">
                <label htmlFor="offer-ends-at" className="sr-only">
                  Offer end date (Dhaka time)
                </label>
                <input
                  id="offer-ends-at"
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="field"
                />
              </div>
              {endsAt && endsIso ? <p className="mt-2 text-xs text-muted-foreground">Ends {formatDhakaDateTime(endsIso)} (Dhaka time)</p> : null}

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <Button type="submit" size="lg" disabled={saving}>
                  <Save aria-hidden="true" />
                  {saving ? "Saving…" : hasExistingOffer ? "Update offer" : "Start offer"}
                </Button>
                <Link href="/admin/offers" className={buttonVariants({ variant: "ghost" })}>
                  Cancel
                </Link>
              </div>
            </AdminPanel>
          </form>

          {hasExistingOffer ? (
            <AdminPanel className="p-5">
              <h2 className="font-display text-xl leading-none">End this offer</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                Ending an offer removes the discount display immediately. You can either keep the current sale price as the
                new normal price, or restore the regular price.
              </p>
              {removeMode ? (
                <div className="mt-4 rounded-[var(--radius-control)] border border-destructive/40 bg-destructive-soft p-3.5">
                  <p className="text-sm font-medium text-destructive">
                    {removeMode === "restore"
                      ? `Remove the offer and restore the price to ৳${Number(product.compare_at_price).toLocaleString("en-IN")}?`
                      : "Remove the offer and keep the current price as the normal price?"}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button type="button" variant="destructive" size="sm" disabled={removing} onClick={removeOffer}>
                      {removing ? "Updating…" : removeMode === "restore" ? "End offer & restore regular price" : "End offer, keep current price"}
                    </Button>
                    <Button type="button" variant="outline" size="sm" disabled={removing} onClick={() => setRemoveMode(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={() => setRemoveMode("end")}>
                    <Trash2 aria-hidden="true" /> End offer · keep current price
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setRemoveMode("restore")}>
                    <Trash2 aria-hidden="true" /> End offer &amp; restore ৳{Number(product.compare_at_price).toLocaleString("en-IN")}
                  </Button>
                </div>
              )}
            </AdminPanel>
          ) : null}
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          <AdminPanel className="p-4">
            <p className="text-xs font-semibold text-muted-foreground">Storefront preview</p>
            <div className="mt-3 rounded-[var(--radius-card)] border border-border bg-surface-1 p-3">
              <p className="line-clamp-2 text-sm font-medium leading-snug">{product.name}</p>
              <div className="mt-2">
                <Price
                  value={Number.isFinite(saleNum) && saleNum > 0 ? saleNum : Number(product.price)}
                  compareAt={Number.isFinite(regularNum) && regularNum > saleNum ? regularNum : null}
                  endsAt={endsIso}
                  size="md"
                />
              </div>
              {previewOffer.onSale && previewOffer.endsAt ? (
                <p className="mt-1.5 text-[11px] font-semibold text-sale">Offer ends {formatDhakaDateTime(previewOffer.endsAt)}</p>
              ) : null}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              The same price is used in the catalog, product page, cart, checkout and Build Advisor.
            </p>
          </AdminPanel>
        </div>
      </div>
    </>
  );
}
