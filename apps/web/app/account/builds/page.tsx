"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  GitBranch,
  Globe2,
  LoaderCircle,
  Lock,
  Pencil,
  PlusCircle,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient, getSession, type BuildView, type CartResult, type SessionUser } from "@/lib/api";
import { SLOT_KEYS } from "@/lib/builder";
import { emitCartChange } from "@/lib/cart-events";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

type Filter = "all" | "manual" | "ai";

const ITEM_ORDER = new Map<string, number>(SLOT_KEYS.map((key, index) => [key, index]));

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "All builds" },
  { key: "manual", label: "Manual builder" },
  { key: "ai", label: "AI advisor" },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function sourceLabel(build: BuildView): string {
  if (build.source === "manual") return "Manual build";
  if (build.source === "guided") return "Guided build";
  return "AI Build Advisor";
}

function checkSummary(build: BuildView): { tone: "ok" | "warn" | "bad"; text: string } {
  const check = build.check;
  if (!check) return { tone: "ok", text: "RigCheck verified" };
  if (check.summary.failed > 0) {
    return { tone: "bad", text: `${check.summary.failed} RigCheck issue${check.summary.failed === 1 ? "" : "s"} — review parts` };
  }
  if (check.missing.length > 0) {
    return { tone: "warn", text: `Missing ${check.missing.length} part${check.missing.length === 1 ? "" : "s"}` };
  }
  const watts = check.estimatedWattage > 0 ? ` · est. load ${check.estimatedWattage} W` : "";
  return { tone: "ok", text: `RigCheck passed${watts}` };
}

export default function MyBuildsPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  const [builds, setBuilds] = useState<BuildView[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [deleteArmed, setDeleteArmed] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getSession().then((u) => {
      if (!cancelled) setUser(u);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (user === undefined || user === null) return;
    let cancelled = false;
    apiClient<{ builds: BuildView[] }>("/api/v1/me/builds")
      .then((data) => {
        if (cancelled) return;
        setBuilds(data.builds);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load your builds");
        setBuilds((prev) => prev ?? []);
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, reload]);

  function handleRefresh() {
    setRefreshing(true);
    setReload((n) => n + 1);
  }

  function replaceBuild(updated: BuildView) {
    setBuilds((prev) => (prev ? prev.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)) : prev));
  }

  async function handleAddToCart(build: BuildView) {
    setBusyId(build.id);
    setError(null);
    setNotice(null);
    try {
      const data = await apiClient<{ cart: CartResult }>(`/api/v1/builds/${build.id}/add-to-cart`, { method: "POST" });
      emitCartChange(data.cart);
      setAddedId(build.id);
      toast.success("Added to cart", {
        description: build.title ?? "All parts from this build are in your cart.",
        action: { label: "View cart", onClick: () => router.push("/cart") },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not add the build to your cart.";
      setError(msg);
      toast.error("Could not add build to cart", { description: msg });
    } finally {
      setBusyId(null);
    }
  }

  async function handleTogglePublic(build: BuildView) {
    setBusyId(build.id);
    setError(null);
    setNotice(null);
    try {
      const data = await apiClient<{ build: BuildView }>(`/api/v1/builds/${build.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPublic: !build.is_public }),
      });
      replaceBuild(data.build);
      setNotice(data.build.is_public ? "Build is now public — copy its link to share it." : "Build is now private. Only you can open it.");
      toast.success(data.build.is_public ? "Build is now public" : "Build is now private", {
        description: data.build.title ?? undefined,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not change the build's visibility.";
      setError(msg);
      toast.error("Could not update visibility", { description: msg });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopy(build: BuildView) {
    if (!build.public_slug) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/build/${build.public_slug}`);
      setCopiedId(build.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === build.id ? null : cur)), 2200);
      toast.success("Link copied", { description: build.title ?? "Public build URL copied to your clipboard." });
    } catch {
      setError("Could not copy automatically — open the build and copy the URL from the address bar.");
      toast.error("Could not copy link");
    }
  }

  async function handleDuplicate(build: BuildView) {
    setBusyId(build.id);
    setError(null);
    setNotice(null);
    try {
      const data = await apiClient<{ build: BuildView }>(`/api/v1/builds/${build.id}/duplicate`, { method: "POST" });
      setBuilds((prev) => (prev ? [data.build, ...prev] : [data.build]));
      setNotice("A private copy was created. Open it in the manual builder to customise it.");
      toast.success("Build duplicated", { description: data.build.title ?? "A private copy was created." });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not duplicate the build.";
      setError(msg);
      toast.error("Could not duplicate build", { description: msg });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(build: BuildView) {
    setBusyId(build.id);
    setError(null);
    setNotice(null);
    try {
      await apiClient<{ deleted: boolean }>(`/api/v1/builds/${build.id}`, { method: "DELETE" });
      setBuilds((prev) => (prev ? prev.filter((b) => b.id !== build.id) : prev));
      setDeleteArmed(null);
      setNotice("Build deleted.");
      toast.success("Build deleted", { description: build.title ?? undefined });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not delete the build.";
      setError(msg);
      toast.error("Could not delete build", { description: msg });
    } finally {
      setBusyId(null);
    }
  }

  async function saveRename(build: BuildView) {
    const nextTitle = editTitle.trim();
    if (!nextTitle) {
      setError("Give the build a name before saving.");
      return;
    }
    setBusyId(build.id);
    setError(null);
    setNotice(null);
    try {
      const data = await apiClient<{ build: BuildView }>(`/api/v1/builds/${build.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title: nextTitle.slice(0, 160) }),
      });
      replaceBuild(data.build);
      setEditingId(null);
      setNotice("Build renamed.");
      toast.success("Build renamed", { description: data.build.title ?? nextTitle });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not rename the build.";
      setError(msg);
      toast.error("Could not rename build", { description: msg });
    } finally {
      setBusyId(null);
    }
  }

  const allBuilds = builds ?? [];
  const shown = allBuilds.filter((b) => (filter === "all" ? true : filter === "manual" ? b.source === "manual" : b.source !== "manual"));
  const manualCount = allBuilds.filter((b) => b.source === "manual").length;
  const aiCount = allBuilds.length - manualCount;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link href="/" className="hover:underline">
          Home
        </Link>{" "}
        <span aria-hidden="true">/</span> <span className="text-foreground">My builds</span>
      </nav>

      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="tag text-primary">Account</p>
          <h1 className="mt-1 font-display text-4xl tracking-tight sm:text-5xl">My builds</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Every PC you&apos;ve built with the Build Advisor or the manual PC Builder. Rename, share, remix or add a whole build to
            your cart.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/pc-builder" prefetch={false} className={buttonVariants({ variant: "primary" })}>
            <PlusCircle aria-hidden="true" /> Open PC Builder
          </Link>
          <Link href="/build-advisor" prefetch={false} className={buttonVariants({ variant: "outline" })}>
            <Sparkles aria-hidden="true" /> Build Advisor
          </Link>
        </div>
      </div>

      <div aria-live="polite" className="mt-4 flex flex-col gap-2 empty:hidden">
        {error ? (
          <p role="alert" className="rounded-[var(--radius)] border border-destructive/50 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="rounded-[var(--radius)] border border-success/50 bg-success/10 px-3 py-2.5 text-sm text-foreground">
            {notice}
          </p>
        ) : null}
      </div>

      {/* Guest */}
      {user === null ? (
        <section className="mt-8 rounded-[var(--radius-card)] border border-border-strong bg-card p-6 text-center sm:p-10">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface-2 text-primary-ink">
            <Lock className="size-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 font-display text-2xl tracking-tight">Sign in to see your builds</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Saved builds are tied to your RigBd account. Your manual-builder draft stays in this browser, so you can keep building
            after signing in.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/login?next=/account/builds" className={buttonVariants({ size: "lg" })}>
              Sign in <ArrowRight aria-hidden="true" />
            </Link>
            <Link href="/register" className={buttonVariants({ size: "lg", variant: "outline" })}>
              Create account
            </Link>
          </div>
        </section>
      ) : user === undefined || builds === null ? (
        <div className="mt-8 grid gap-4 md:grid-cols-2" aria-label="Loading your builds" aria-busy="true">
          {[0, 1].map((i) => (
            <div key={i} className="animate-pulse rounded-[var(--radius-card)] border border-border bg-card p-5">
              <div className="flex gap-2">
                <div className="h-5 w-24 rounded-full bg-muted" />
                <div className="h-5 w-16 rounded-full bg-muted" />
              </div>
              <div className="mt-3 h-7 w-2/3 rounded bg-muted" />
              <div className="mt-4 space-y-2.5">
                {[0, 1, 2, 3].map((j) => (
                  <div key={j} className="h-9 rounded bg-muted" />
                ))}
              </div>
              <div className="mt-5 h-9 w-full rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : builds === null ? null : (
        <>
          {/* Filters + refresh */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter builds">
              {FILTERS.map((f) => {
                const count = f.key === "all" ? allBuilds.length : f.key === "manual" ? manualCount : aiCount;
                const active = filter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(f.key)}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface-1 text-foreground hover:bg-accent",
                    )}
                  >
                    {f.label} <span className={cn("tabular font-mono text-[11px]", active ? "opacity-80" : "text-muted-foreground")}>({count})</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {refreshing ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>

          {allBuilds.length === 0 ? (
            <section className="mt-6 rounded-[var(--radius-card)] border border-dashed border-border-strong bg-card p-6 text-center sm:p-10">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface-2 text-primary-ink">
                <Sparkles className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-3 font-display text-2xl tracking-tight">No saved builds yet</h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                Describe the PC you want to the AI advisor, or pick parts yourself in the PC Builder — every compatible build you
                save will appear here.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Link href="/pc-builder" className={buttonVariants({ size: "lg" })}>
                  Start a manual build <ArrowRight aria-hidden="true" />
                </Link>
                <Link href="/build-advisor" className={buttonVariants({ size: "lg", variant: "outline" })}>
                  Ask the Build Advisor
                </Link>
              </div>
            </section>
          ) : shown.length === 0 ? (
            <p className="mt-6 rounded-[var(--radius)] border border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
              No {filter === "manual" ? "manual" : "AI"} builds yet. Try another filter above.
            </p>
          ) : (
            <ul className="mt-5 grid items-start gap-4 md:grid-cols-2">
              {shown.map((build) => {
                const summary = checkSummary(build);
                const busy = busyId === build.id;
                const editing = editingId === build.id;
                const armed = deleteArmed === build.id;
                const slug = build.public_slug;
                const isManual = build.source === "manual";
                return (
                  <li key={build.id} className="rounded-[var(--radius-card)] border border-border bg-card p-4 sm:p-5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5",
                          isManual ? "border-primary/40 bg-primary/10 text-primary-ink" : "border-border bg-surface-2 text-foreground",
                        )}
                      >
                        {isManual ? <GitBranch className="size-3" aria-hidden="true" /> : <Sparkles className="size-3" aria-hidden="true" />}
                        {sourceLabel(build)}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5",
                          build.is_public ? "border-success/40 bg-success/10 text-success" : "border-border bg-surface-2 text-muted-foreground",
                        )}
                      >
                        {build.is_public ? <Globe2 className="size-3" aria-hidden="true" /> : <Lock className="size-3" aria-hidden="true" />}
                        {build.is_public ? "Public" : "Private"}
                      </span>
                      <span className="ml-auto font-medium text-muted-foreground">{formatDate(build.created_at)}</span>
                    </div>

                    {editing ? (
                      <form
                        className="mt-3 flex flex-wrap items-end gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void saveRename(build);
                        }}
                      >
                        <label className="min-w-0 flex-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Build name
                          <input
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value.slice(0, 160))}
                            maxLength={160}
                            autoFocus
                            className="field mt-1 text-sm font-normal normal-case tracking-normal"
                          />
                        </label>
                        <Button type="submit" size="sm" disabled={busy}>
                          {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null} Save
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingId(null);
                            setError(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </form>
                    ) : (
                      <div className="mt-2 flex items-start justify-between gap-2">
                        <h2 className="min-w-0 break-words font-display text-2xl leading-tight tracking-tight">
                          {build.title ?? "Custom PC build"}
                        </h2>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(build.id);
                            setEditTitle(build.title ?? "");
                            setError(null);
                          }}
                          aria-label={`Rename ${build.title ?? "build"}`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    <ul className="mt-3 divide-y divide-foreground/10 border-y border-foreground/10">
                      {[...build.items]
                        .sort((a, b) => (ITEM_ORDER.get(a.category_slug) ?? 99) - (ITEM_ORDER.get(b.category_slug) ?? 99))
                        .map((item) => (
                        <li key={item.id} className="flex items-center gap-2.5 py-1.5 text-xs">
                          <span className="w-20 shrink-0 truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            {item.category_name}
                          </span>
                          <Link href={`/products/${item.product_slug}`} prefetch={false} className="min-w-0 flex-1 truncate font-medium hover:underline">
                            {item.product_name}
                          </Link>
                          <span className="tabular shrink-0 font-mono font-semibold">{formatBDT(item.price_snapshot)}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="tabular font-mono text-lg font-bold">{formatBDT(build.total_price)}</p>
                      <p
                        className={cn(
                          "inline-flex items-center gap-1 text-xs font-medium",
                          summary.tone === "bad" ? "text-destructive" : summary.tone === "warn" ? "text-foreground" : "text-success",
                        )}
                      >
                        {summary.tone === "ok" ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : null}
                        {summary.text}
                      </p>
                    </div>

                    {addedId === build.id ? (
                      <div className="mt-3 flex items-start gap-2 rounded-[var(--radius-control)] border border-success/50 bg-success/10 px-3 py-2 text-xs">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                        <p>
                          Added every part to your cart.{" "}
                          <Link href="/cart" className="font-semibold text-primary-ink underline underline-offset-4">
                            View cart
                          </Link>
                        </p>
                      </div>
                    ) : null}

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <Button size="sm" onClick={() => void handleAddToCart(build)} disabled={busy || build.check?.ok === false}>
                        {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <ShoppingCart aria-hidden="true" />}
                        Add all to cart
                      </Button>
                      {slug ? (
                        <Link href={`/pc-builder?remix=${slug}`} prefetch={false} className={buttonVariants({ size: "sm", variant: "outline" })}>
                          <GitBranch aria-hidden="true" /> Remix in builder
                        </Link>
                      ) : null}
                      {slug ? (
                        <Link href={`/build/${slug}`} prefetch={false} className={buttonVariants({ size: "sm", variant: "outline" })}>
                          View build
                        </Link>
                      ) : null}
                      <Button size="sm" variant="outline" onClick={() => void handleTogglePublic(build)} disabled={busy}>
                        {build.is_public ? <Lock aria-hidden="true" /> : <Globe2 aria-hidden="true" />}
                        {build.is_public ? "Make private" : "Make public"}
                      </Button>
                      {build.is_public && slug ? (
                        <Button size="sm" variant="outline" onClick={() => void handleCopy(build)}>
                          <Copy aria-hidden="true" /> {copiedId === build.id ? "Copied!" : "Copy link"}
                        </Button>
                      ) : null}
                      <Button size="sm" variant="ghost" onClick={() => void handleDuplicate(build)} disabled={busy}>
                        Duplicate
                      </Button>
                      {armed ? (
                        <span className="inline-flex items-center gap-2 text-xs">
                          <span className="text-muted-foreground">Delete this build?</span>
                          <button
                            type="button"
                            onClick={() => void handleDelete(build)}
                            disabled={busy}
                            className="font-semibold text-destructive underline underline-offset-2 disabled:opacity-60"
                          >
                            Yes, delete
                          </button>
                          <button type="button" onClick={() => setDeleteArmed(null)} className="text-muted-foreground underline underline-offset-2">
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteArmed(build.id)}
                          disabled={busy}
                          aria-label={`Delete ${build.title ?? "build"}`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-xs font-semibold text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" /> Delete
                        </button>
                      )}
                    </div>

                    {build.is_public && slug ? (
                      <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">/build/{slug}</p>
                    ) : null}
                    {build.check?.ok === false ? (
                      <p className="mt-2 flex items-start gap-1.5 text-[11px] text-destructive">
                        <X className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        This build needs attention (a part may be out of stock) — open it in the manual builder to fix it before adding
                        to cart.
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </main>
  );
}
