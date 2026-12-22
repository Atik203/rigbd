"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";

import { AdminEmpty, AdminError, AdminLoading, AdminPageHeader, AdminPanel, StatusPill } from "@/components/admin/ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import type { AdminBanner, BannerStatus } from "@/lib/admin-types";
import { PLACEMENT_LABELS, THEME_LABELS, bannerStatus } from "@/lib/admin-types";
import { formatDhakaDateTime } from "@/lib/offers";
import { cn } from "@/lib/utils";

const THEME_CHIP: Record<string, string> = {
  board: "border-board-line bg-board text-board-fg",
  copper: "border-transparent bg-primary text-primary-foreground",
  silkscreen: "border-border bg-surface-2 text-foreground",
  ink: "border-[#1f4638] bg-[#071b14] text-board-fg",
};

function toneFor(status: BannerStatus): "success" | "info" | "warning" | "neutral" {
  if (status === "live") return "success";
  if (status === "scheduled") return "info";
  if (status === "expired") return "warning";
  return "neutral";
}

export default function AdminBannersPage() {
  const [banners, setBanners] = useState<AdminBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiClient<{ banners: AdminBanner[] }>("/api/v1/admin/banners");
        if (!cancelled) {
          setBanners(data.banners ?? []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load banners");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  async function toggleActive(banner: AdminBanner) {
    setBusyId(banner.id);
    setError(null);
    try {
      const data = await apiClient<{ banner: AdminBanner }>(`/api/v1/admin/banners/${banner.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !banner.is_active }),
      });
      setBanners((list) => list.map((b) => (b.id === banner.id ? data.banner : b)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update banner");
    } finally {
      setBusyId(null);
    }
  }

  async function removeBanner(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await apiClient(`/api/v1/admin/banners/${id}`, { method: "DELETE" });
      setBanners((list) => list.filter((b) => b.id !== id));
      setConfirmId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete banner");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Banners"
        description="Hero slides, promo cards and the top strip announcement. Only active banners inside their schedule window appear on the storefront."
      >
        <Link href="/admin/banners/new" className={buttonVariants({ variant: "primary", size: "sm" })}>
          <Plus aria-hidden="true" /> New banner
        </Link>
      </AdminPageHeader>

      {error ? <div className="mb-4"><AdminError message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} /></div> : null}
      {loading ? <AdminLoading label="Loading banners…" /> : null}

      {!loading && banners.length === 0 && !error ? (
        <AdminEmpty
          title="No banners yet"
          description="Create a hero slide for the home page, a promo card, or a short top-strip announcement."
        >
          <Link href="/admin/banners/new" className={buttonVariants({ variant: "primary", size: "sm" })}>
            <Plus aria-hidden="true" /> Create a banner
          </Link>
        </AdminEmpty>
      ) : null}

      {!loading && banners.length > 0 ? (
        <AdminPanel className="divide-y divide-border">
          {banners.map((banner) => {
            const status = bannerStatus(banner);
            const busy = busyId === banner.id;
            return (
              <div key={banner.id} className="p-4">
                <div className="flex flex-col gap-4 md:flex-row md:items-center">
                  <div
                    className={cn(
                      "hidden h-[76px] w-40 shrink-0 flex-col justify-between overflow-hidden rounded-[var(--radius-control)] border p-2.5 sm:flex",
                      THEME_CHIP[banner.theme] ?? THEME_CHIP.board,
                    )}
                    aria-hidden="true"
                  >
                    {banner.badge ? (
                      <span className="w-fit rounded-[3px] bg-black/15 px-1.5 py-0.5 text-[9px] font-bold leading-none">{banner.badge}</span>
                    ) : <span />}
                    <span className="line-clamp-2 font-display text-sm leading-[1.02]">{banner.title}</span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-foreground">{banner.title}</h2>
                      <StatusPill tone={toneFor(status)}>{status}</StatusPill>
                    </div>
                    {banner.subtitle ? <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{banner.subtitle}</p> : null}
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground">{PLACEMENT_LABELS[banner.placement]}</span>
                      <span>{THEME_LABELS[banner.theme]}</span>
                      <span>Order {banner.sort_order}</span>
                      <span>
                        {banner.starts_at || banner.ends_at
                          ? `${banner.starts_at ? formatDhakaDateTime(banner.starts_at) : "Now"} → ${banner.ends_at ? formatDhakaDateTime(banner.ends_at) : "No end"} (Dhaka)`
                          : "Always on while active"}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={banner.is_active}
                      aria-label={banner.is_active ? `Pause banner: ${banner.title}` : `Activate banner: ${banner.title}`}
                      disabled={busy}
                      onClick={() => toggleActive(banner)}
                      className={cn(
                        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50",
                        banner.is_active ? "border-primary bg-primary" : "border-border-strong bg-surface-2",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "block size-4 rounded-full bg-surface-1 shadow-sm transition-transform",
                          banner.is_active ? "translate-x-[22px]" : "translate-x-1",
                        )}
                      />
                    </button>
                    <Link href={`/admin/banners/${banner.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      <Pencil aria-hidden="true" /> Edit
                    </Link>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmId(banner.id)} disabled={busy}>
                      <Trash2 aria-hidden="true" /> Delete
                    </Button>
                  </div>
                </div>

                {confirmId === banner.id ? (
                  <div role="alertdialog" aria-label="Confirm banner deletion" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-destructive/40 bg-destructive-soft px-3.5 py-2.5">
                    <p className="text-sm text-destructive">
                      Delete <span className="font-semibold">“{banner.title}”</span>? This cannot be undone.
                    </p>
                    <div className="flex items-center gap-2">
                      <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => removeBanner(banner.id)}>
                        {busy ? "Deleting…" : "Delete banner"}
                      </Button>
                      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setConfirmId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </AdminPanel>
      ) : null}
    </>
  );
}
