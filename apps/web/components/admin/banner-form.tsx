"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Save } from "lucide-react";

import { AdminError, AdminLoading, AdminNotice, AdminPageHeader, AdminPanel } from "@/components/admin/ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import type { AdminBanner, BannerPlacement, BannerTheme } from "@/lib/admin-types";
import { PLACEMENT_LABELS, THEME_LABELS } from "@/lib/admin-types";
import { dhakaInputToIso, toDhakaLocalInput } from "@/lib/offers";
import { cn } from "@/lib/utils";

const PLACEMENTS: BannerPlacement[] = ["home_hero", "home_promo", "top_strip"];
const THEMES: BannerTheme[] = ["board", "copper", "silkscreen", "ink"];

const THEME_PREVIEW: Record<BannerTheme, string> = {
  board: "border-board-line bg-board text-board-fg",
  copper: "border-transparent bg-primary text-primary-foreground",
  silkscreen: "border-border bg-surface-2 text-foreground",
  ink: "border-[#1f4638] bg-[#071b14] text-board-fg",
};

function isSafeHref(value: string): boolean {
  return /^(\/|https?:\/\/)/.test(value);
}

export function BannerForm({ bannerId }: { bannerId?: string }) {
  const router = useRouter();
  const editing = Boolean(bannerId);

  const [placement, setPlacement] = useState<BannerPlacement>("home_hero");
  const [theme, setTheme] = useState<BannerTheme>("board");
  const [badge, setBadge] = useState("");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [ctaLabel, setCtaLabel] = useState("");
  const [ctaHref, setCtaHref] = useState("");
  const [secondaryCtaLabel, setSecondaryCtaLabel] = useState("");
  const [secondaryCtaHref, setSecondaryCtaHref] = useState("");
  const [sortOrder, setSortOrder] = useState("10");
  const [isActive, setIsActive] = useState(true);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");

  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!bannerId) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await apiClient<{ banners: AdminBanner[] }>("/api/v1/admin/banners");
        const banner = data.banners.find((b) => b.id === bannerId);
        if (!banner) throw new Error("Banner not found. It may have been deleted.");
        if (cancelled) return;
        setPlacement(banner.placement);
        setTheme(banner.theme);
        setBadge(banner.badge ?? "");
        setTitle(banner.title);
        setSubtitle(banner.subtitle ?? "");
        setImageUrl(banner.image_url ?? "");
        setCtaLabel(banner.cta_label ?? "");
        setCtaHref(banner.cta_href ?? "");
        setSecondaryCtaLabel(banner.secondary_cta_label ?? "");
        setSecondaryCtaHref(banner.secondary_cta_href ?? "");
        setSortOrder(String(banner.sort_order));
        setIsActive(banner.is_active);
        setStartsAt(toDhakaLocalInput(banner.starts_at));
        setEndsAt(toDhakaLocalInput(banner.ends_at));
        setLoadError(null);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load banner");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bannerId, reloadKey]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);

    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setError("Title must be at least 2 characters.");
      return;
    }
    if (ctaHref.trim() && !isSafeHref(ctaHref.trim())) {
      setError("Primary CTA link must start with / or http(s)://.");
      return;
    }
    if (secondaryCtaHref.trim() && !isSafeHref(secondaryCtaHref.trim())) {
      setError("Secondary CTA link must start with / or http(s)://.");
      return;
    }
    const cleanImage = imageUrl.trim();
    if (cleanImage) {
      try {
        const parsed = new URL(cleanImage);
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("bad protocol");
      } catch {
        setError("Image URL must be a valid http(s) URL.");
        return;
      }
    }
    const startsIso = dhakaInputToIso(startsAt);
    const endsIso = dhakaInputToIso(endsAt);
    if (startsIso && endsIso && new Date(startsIso) > new Date(endsIso)) {
      setError("End date must be after the start date.");
      return;
    }

    const payload = {
      placement,
      theme,
      badge: badge.trim() || null,
      title: cleanTitle,
      subtitle: subtitle.trim() || null,
      imageUrl: cleanImage || null,
      ctaLabel: ctaLabel.trim() || null,
      ctaHref: ctaHref.trim() || null,
      secondaryCtaLabel: secondaryCtaLabel.trim() || null,
      secondaryCtaHref: secondaryCtaHref.trim() || null,
      sortOrder: Number(sortOrder) || 0,
      isActive,
      startsAt: startsIso,
      endsAt: endsIso,
    };

    setSaving(true);
    try {
      if (editing) {
        await apiClient<{ banner: AdminBanner }>(`/api/v1/admin/banners/${bannerId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSaved(true);
        router.refresh();
      } else {
        await apiClient<{ banner: AdminBanner }>("/api/v1/admin/banners", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        router.push("/admin/banners");
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save banner");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <AdminLoading label="Loading banner…" />;
  if (loadError) {
    return (
      <>
        <AdminPageHeader title="Edit banner" />
        <AdminError message={loadError} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
        <Link href="/admin/banners" className={cn(buttonVariants({ variant: "outline" }), "mt-4")}>
          Back to banners
        </Link>
      </>
    );
  }

  return (
    <>
      <AdminPageHeader
        title={editing ? "Edit banner" : "New banner"}
        description="Banners appear on the home hero carousel, the promo grid or the top announcement strip while they are active and inside their scheduled window."
      />

      <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          {error ? (
            <div role="alert" className="rounded-[var(--radius-card)] border border-destructive/40 bg-destructive-soft px-4 py-3 text-sm font-medium text-destructive">
              {error}
            </div>
          ) : null}
          {saved ? <AdminNotice>Banner saved. The storefront picks up changes on the next page load.</AdminNotice> : null}

          <AdminPanel className="p-5">
            <h2 className="font-display text-xl leading-none">Placement &amp; design</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Placement
                <select value={placement} onChange={(e) => setPlacement(e.target.value as BannerPlacement)} className="field mt-1.5">
                  {PLACEMENTS.map((p) => (
                    <option key={p} value={p}>
                      {PLACEMENT_LABELS[p]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-muted-foreground">
                Colour theme
                <select value={theme} onChange={(e) => setTheme(e.target.value as BannerTheme)} className="field mt-1.5">
                  {THEMES.map((t) => (
                    <option key={t} value={t}>
                      {THEME_LABELS[t]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Sort order
                <input type="number" min={0} max={999} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="field mt-1.5" />
                <span className="mt-1 block text-[11px] font-normal text-muted-foreground">Lower numbers appear first.</span>
              </label>
              <div className="flex flex-col justify-end">
                <label className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] border border-border bg-surface-2/50 px-3 py-2.5 text-sm font-medium">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="size-4 accent-[var(--primary)]" />
                  Active (visible on the storefront)
                </label>
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Start date (optional)
                <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="field mt-1.5" />
              </label>
              <label className="text-xs font-semibold text-muted-foreground">
                End date (optional)
                <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="field mt-1.5" />
              </label>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">Times use Asia/Dhaka (GMT+6). Leave blank to start immediately / never expire.</p>
          </AdminPanel>

          <AdminPanel className="p-5">
            <h2 className="font-display text-xl leading-none">Content</h2>
            <div className="mt-4 flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
                <label className="text-xs font-semibold text-muted-foreground">
                  Badge (optional)
                  <input value={badge} onChange={(e) => setBadge(e.target.value)} maxLength={40} placeholder="RigCheck inside" className="field mt-1.5" />
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  Title
                  <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="Build it right the first time." className="field mt-1.5" />
                </label>
              </div>
              <label className="text-xs font-semibold text-muted-foreground">
                Subtitle (optional)
                <textarea value={subtitle} onChange={(e) => setSubtitle(e.target.value)} maxLength={400} rows={3} placeholder="One or two short sentences shown under the title." className="field mt-1.5 min-h-20 resize-y" />
              </label>
              <label className="text-xs font-semibold text-muted-foreground">
                Image URL (optional)
                <input
                  value={imageUrl}
                  onChange={(e) => {
                    setImageUrl(e.target.value);
                    setImageFailed(false);
                  }}
                  placeholder="https://…"
                  className="field mt-1.5"
                />
                <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                  For home hero slides, use a text-free visual — the title, subtitle and buttons are rendered by RigBd. Leave blank to show the interactive RigBd mainboard.
                </span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Primary button label
                  <input value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} maxLength={40} placeholder="Open Build Advisor" className="field mt-1.5" />
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  Primary button link
                  <input value={ctaHref} onChange={(e) => setCtaHref(e.target.value)} maxLength={400} placeholder="/build-advisor" className="field mt-1.5" />
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  Secondary button label (optional)
                  <input value={secondaryCtaLabel} onChange={(e) => setSecondaryCtaLabel(e.target.value)} maxLength={40} placeholder="Browse the catalog" className="field mt-1.5" />
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  Secondary button link
                  <input value={secondaryCtaHref} onChange={(e) => setSecondaryCtaHref(e.target.value)} maxLength={400} placeholder="/catalog" className="field mt-1.5" />
                </label>
              </div>
              <p className="text-[11px] text-muted-foreground">Links can be site paths starting with / (e.g. /catalog?category=graphics-card) or full https:// URLs.</p>
            </div>
          </AdminPanel>
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          <AdminPanel className="p-4">
            <p className="text-xs font-semibold text-muted-foreground">Preview</p>
            <div className={cn("mt-2.5 flex min-h-[132px] flex-col justify-between overflow-hidden rounded-[var(--radius-card)] border p-4", THEME_PREVIEW[theme])}>
              <div>
                {badge.trim() ? (
                  <span className="inline-flex rounded-[var(--radius-chip)] bg-black/15 px-2 py-0.5 text-[10px] font-bold leading-tight">{badge.trim()}</span>
                ) : null}
                <p className="mt-1.5 font-display text-xl leading-[1.02]">{title.trim() || "Banner title"}</p>
                {subtitle.trim() ? <p className="mt-1.5 line-clamp-3 text-[11px] leading-snug opacity-85">{subtitle.trim()}</p> : null}
              </div>
              {ctaLabel.trim() ? <p className="mt-3 text-xs font-bold">{ctaLabel.trim()} →</p> : null}
            </div>
            {imageUrl.trim() && !imageFailed ? (
              <div className="relative mt-3 aspect-[5/3] w-full overflow-hidden rounded-[var(--radius-card)] border border-border bg-media-stage">
                <Image
                  src={imageUrl.trim()}
                  alt=""
                  fill
                  unoptimized
                  sizes="300px"
                  className="object-cover"
                  onError={() => setImageFailed(true)}
                />
              </div>
            ) : null}
            {imageFailed ? <p className="mt-2 text-[11px] text-destructive">The image URL could not be loaded. Check the link.</p> : null}
          </AdminPanel>

          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg" disabled={saving}>
              <Save aria-hidden="true" />
              {saving ? "Saving…" : editing ? "Save changes" : "Create banner"}
            </Button>
            <Link href="/admin/banners" className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
              Cancel
            </Link>
          </div>
        </div>
      </form>
    </>
  );
}
