"use client";

import type { Intent } from "@rigbd/shared";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";

import { ProductImage } from "@/components/product-image";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient, type BuildView, type CartResult, type SwapOption } from "@/lib/api";
import { emitCartChange } from "@/lib/cart-events";
import { formatBDT } from "@/lib/format";

const USES = ["gaming", "editing", "coding", "office", "streaming", "3d", "general"] as const;
const CATEGORY_ORDER = ["processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"];

interface ExtractResult {
  intent: Intent | null;
  provider: string;
  model: string;
  fallback: boolean;
  message?: string;
}

export default function BuildAdvisorPage() {
  const [text, setText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractInfo, setExtractInfo] = useState<ExtractResult | null>(null);
  const [budget, setBudget] = useState("");
  const [use, setUse] = useState<string>("gaming");
  const [target, setTarget] = useState("");
  const [brands, setBrands] = useState("");
  const [color, setColor] = useState("");
  const [formFactor, setFormFactor] = useState("");
  const [building, setBuilding] = useState(false);
  const [build, setBuild] = useState<BuildView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [swapFor, setSwapFor] = useState<string | null>(null);
  const [swapOptions, setSwapOptions] = useState<SwapOption[]>([]);
  const [busyCat, setBusyCat] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient<{ user: { id: string } | null }>("/api/v1/auth/session")
      .then((d) => {
        if (!cancelled) setAuthed(Boolean(d.user));
      })
      .catch(() => {
        if (!cancelled) setAuthed(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function applyIntent(intent: Intent) {
    setBudget(intent.budgetBdt ? String(intent.budgetBdt) : "");
    setUse(intent.primaryUse ?? "general");
    setTarget(intent.target ?? "");
    setBrands(intent.brands.join(", "));
    setColor(intent.color ?? "");
    setFormFactor(intent.formFactor ?? "");
  }

  async function extract() {
    setExtracting(true);
    setError(null);
    try {
      const result = await apiClient<ExtractResult>("/api/v1/builds/extract", {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      setExtractInfo(result);
      if (result.intent) applyIntent(result.intent);
      else setNotice(result.message ?? "Extraction unavailable — fill the guided form below.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setExtracting(false);
    }
  }

  function currentIntent(): Intent {
    const budgetBdt = budget ? Number(budget) : null;
    return {
      budgetBdt,
      primaryUse: (USES.includes(use as (typeof USES)[number]) ? use : "general") as Intent["primaryUse"],
      target: target || null,
      brands: brands.split(",").map((b) => b.trim()).filter(Boolean),
      avoidBrands: [],
      formFactor: (formFactor || null) as Intent["formFactor"],
      color: color || null,
      notes: null,
      confidence: extractInfo?.intent?.confidence ?? 0.5,
      missingFields: budgetBdt ? [] : ["budgetBdt"],
    };
  }

  async function createBuild() {
    setBuilding(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiClient<{ build: BuildView }>("/api/v1/builds", {
        method: "POST",
        body: JSON.stringify({
          intent: currentIntent(),
          promptText: text || undefined,
          model: extractInfo?.model,
        }),
      });
      setBuild(data.build);
      setSwapFor(null);
      setSwapOptions([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Build failed");
    } finally {
      setBuilding(false);
    }
  }

  async function loadSwapOptions(category: string) {
    if (!build) return;
    setBusyCat(category);
    setError(null);
    try {
      const data = await apiClient<{ options: SwapOption[] }>(`/api/v1/builds/${build.id}/swap-options`, {
        method: "POST",
        body: JSON.stringify({ category }),
      });
      setSwapFor(category);
      setSwapOptions(data.options);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load swap options");
    } finally {
      setBusyCat(null);
    }
  }

  async function applySwap(category: string, productId: string) {
    if (!build) return;
    setBusyCat(category);
    setError(null);
    try {
      const data = await apiClient<{ build: BuildView }>(`/api/v1/builds/${build.id}/swap`, {
        method: "POST",
        body: JSON.stringify({ category, productId }),
      });
      setBuild(data.build);
      setSwapFor(null);
      setSwapOptions([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Swap failed RigCheck");
    } finally {
      setBusyCat(null);
    }
  }

  async function addAllToCart() {
    if (!build || adding) return;
    setAdding(true);
    setError(null);
    try {
      const data = await apiClient<{ cart: CartResult }>(`/api/v1/builds/${build.id}/add-to-cart`, { method: "POST" });
      emitCartChange(data.cart);
      setNotice("Entire build added to cart.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add build to cart");
    } finally {
      setAdding(false);
    }
  }

  async function shareBuild() {
    if (!build) return;
    try {
      const data = await apiClient<{ build: BuildView }>(`/api/v1/builds/${build.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPublic: true }),
      });
      setBuild(data.build);
      setNotice("Build is now public — share the link below.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not share build");
    }
  }

  const budgetNum = budget ? Number(budget) : null;
  const shareUrl = build?.public_slug && build.is_public
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/build/${build.public_slug}`
    : null;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Build Advisor</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Describe your dream PC in English, Bangla or Banglish — AI extracts the budget and
        requirements, you confirm them, and our deterministic RigCheck engine assembles a
        compatible build from in-stock parts.
      </p>
      {authed === false ? (
        <p className="mt-4 rounded-[var(--radius)] border border-warning/50 bg-warning/10 px-4 py-3 text-sm text-warning" role="status">
          <Link href="/login?next=/build-advisor" className="font-semibold underline underline-offset-4">
            Log in
          </Link>{" "}
          to extract intent and build your PC.
        </p>
      ) : null}

      <section className="mt-8 rounded-[var(--radius)] border border-foreground/25 bg-card p-4 sm:p-5">
        <p className="tag text-primary">Step 1 of 3</p>
        <label className="mt-2 block text-sm font-medium" htmlFor="build-text">
          Your request
        </label>
        <textarea
          id="build-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. ৪৫ হাজার টাকার মধ্যে অফিস আর লাইট গেমিং এর জন্য PC, white case"
          className="field mt-2 min-h-24"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={extract} disabled={extracting || text.trim().length < 3}>
            {extracting ? (
              <>
                <LoaderCircle aria-hidden="true" className="animate-spin" /> Extracting…
              </>
            ) : (
              <>
                <Sparkles aria-hidden="true" /> Extract intent with AI
              </>
            )}
          </Button>
          {extractInfo ? (
            <span className="text-xs text-muted-foreground">
              {extractInfo.fallback
                ? "AI unavailable — continue with the guided form below"
                : `Request parsed · confidence ${Math.round((extractInfo.intent?.confidence ?? 0) * 100)}%`}
            </span>
          ) : null}
        </div>
        {extractInfo?.intent?.missingFields?.length ? (
          <p className="mt-2 rounded-[var(--radius)] border border-warning/50 bg-warning/10 px-3 py-2 text-sm text-warning" role="status">
            Missing: {extractInfo.intent.missingFields.join(", ")} — fill them in below.
          </p>
        ) : null}
        {extractInfo?.intent && !extractInfo.fallback ? (
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>AI read: budget {extractInfo.intent.budgetBdt ? formatBDT(extractInfo.intent.budgetBdt) : "—"}</span>
            <span aria-hidden="true" className="text-primary">→</span>
            <span>use {extractInfo.intent.primaryUse ?? "—"}</span>
            <span aria-hidden="true" className="text-primary">→</span>
            <span>you confirm below (human in the loop)</span>
          </p>
        ) : null}
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (budgetNum && !building) void createBuild();
        }}
        className="mt-5 rounded-[var(--radius)] border border-foreground/25 bg-card p-4 sm:p-5"
      >
        <p className="tag text-primary">Step 2 of 3</p>
        <h2 className="mt-1 text-base font-semibold">Edit anything the AI got wrong</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Budget (৳)
            <input type="number" inputMode="numeric" min={1} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 120000" className="field" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Primary use
            <select value={use} onChange={(e) => setUse(e.target.value)} className="field">
              {USES.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Target (optional)
            <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="1080p / 1440p / 4K" className="field" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Preferred brands (comma separated)
            <input value={brands} onChange={(e) => setBrands(e.target.value)} placeholder="NVIDIA, AMD, Intel…" className="field" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Color preference
            <input value={color} onChange={(e) => setColor(e.target.value)} placeholder="White / Black" className="field" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Form factor
            <select value={formFactor} onChange={(e) => setFormFactor(e.target.value)} className="field">
              <option value="">Any</option>
              <option value="ATX">ATX</option>
              <option value="mATX">mATX</option>
              <option value="ITX">ITX</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={building || !budgetNum} size="lg">
            {building ? (
              <>
                <LoaderCircle aria-hidden="true" className="animate-spin" /> Building…
              </>
            ) : (
              "Build my PC"
            )}
          </Button>
          {!budgetNum ? (
            <p className="text-xs text-muted-foreground">Set a budget to enable building.</p>
          ) : null}
        </div>
      </form>

      <div aria-live="polite" className="mt-4 flex flex-col gap-2">
        {error ? (
          <p className="rounded-[var(--radius)] border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
        ) : null}
        {notice ? (
          <p className="rounded-[var(--radius)] border border-success/50 bg-success/10 px-3 py-2 text-sm text-success">{notice}</p>
        ) : null}
      </div>

      {build ? (
        <section className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="tag text-primary">Step 3 of 3</p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl">Your build sheet</h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/50 bg-success/10 px-3 py-1 text-xs font-semibold text-success">
              <ShieldCheck aria-hidden="true" className="size-4" /> RigCheck passed
            </span>
          </div>

          <div className="mt-5 rounded-[var(--radius)] border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="tag text-muted-foreground">Total</p>
                <p className="tabular font-mono text-3xl font-bold">{formatBDT(build.total_price)}</p>
              </div>
              {budgetNum ? (
                <p className="tabular font-mono text-sm text-muted-foreground">
                  {((Number(build.total_price) / budgetNum) * 100).toFixed(0)}% of {formatBDT(budgetNum)} budget
                </p>
              ) : null}
            </div>
            {budgetNum ? (
              <div
                className="mt-2 h-2.5 w-full overflow-hidden rounded-full border border-foreground/20 bg-muted"
                role="img"
                aria-label={`${formatBDT(build.total_price)} of ${formatBDT(budgetNum)} budget`}
              >
                <div
                  className="h-full bg-success transition-[width] duration-500"
                  style={{ width: `${Math.min(100, (Number(build.total_price) / budgetNum) * 100)}%` }}
                />
              </div>
            ) : null}
            {build.warnings?.length ? (
              <p className="mt-3 rounded-[var(--radius)] border border-warning/50 bg-warning/10 px-3 py-2 text-sm text-warning">
                {build.warnings.join(" · ")}
              </p>
            ) : null}

            <ul className="mt-4 divide-y divide-foreground/15 border-y border-foreground/15">
              {CATEGORY_ORDER.filter((c) => build.items.some((i) => i.category_slug === c)).map((cat) => {
                const item = build.items.find((i) => i.category_slug === cat)!;
                return (
                  <li key={cat} className="py-3">
                    <div className="flex items-start gap-3">
                      <span className="tag mt-0.5 w-24 shrink-0 text-primary">
                        {item.category_name}
                      </span>
                      <div className="relative hidden h-14 w-16 shrink-0 overflow-hidden rounded-[var(--radius)] border border-foreground/15 bg-white sm:block">
                        <ProductImage src={item.image_urls?.[0]} alt={item.product_name} sizes="64px" className="object-contain p-1" compact />
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link href={`/products/${item.product_slug}`} className="font-semibold leading-snug hover:underline">
                          {item.product_name}
                        </Link>
                        {item.reason ? <p className="mt-0.5 text-xs text-muted-foreground">{item.reason}</p> : null}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="tabular font-mono text-sm font-bold">{formatBDT(item.price_snapshot)}</p>
                        <Button size="sm" variant="outline" className="mt-1" disabled={busyCat === cat} onClick={() => (swapFor === cat ? setSwapFor(null) : loadSwapOptions(cat))}>
                          {busyCat === cat ? "Loading…" : swapFor === cat ? "Close" : "Swap"}
                        </Button>
                      </div>
                    </div>
                    {swapFor === cat ? (
                      <div className="mt-3 rounded-[var(--radius)] border border-dashed border-foreground/30 bg-background p-3">
                        {swapOptions.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No compatible alternatives within budget.</p>
                        ) : (
                          <ul className="flex flex-col gap-2">
                            {swapOptions.map((o) => (
                              <li key={o.product.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                <span className="min-w-0 flex-1 truncate">{o.product.name}</span>
                                <span className="tabular flex items-center gap-2 font-mono text-xs">
                                  {formatBDT(o.product.price)}{" "}
                                  <span className={o.priceDelta > 0 ? "text-destructive" : "text-success"}>
                                    ({o.priceDelta >= 0 ? "+" : "−"}{formatBDT(Math.abs(o.priceDelta))})
                                  </span>
                                </span>
                                <Button size="sm" disabled={busyCat === cat} onClick={() => applySwap(cat, o.product.id)}>
                                  <Check aria-hidden="true" /> Use this
                                </Button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={addAllToCart} disabled={adding}>
                {adding ? "Adding…" : "Add entire build to cart"}
              </Button>
              <Link href="/cart" className={buttonVariants({ size: "lg", variant: "outline" })}>View cart</Link>
              {!build.is_public ? (
                <Button size="lg" variant="ghost" onClick={shareBuild}>Make public &amp; share</Button>
              ) : null}
            </div>
            {shareUrl ? (
              <p className="mt-2 break-all font-mono text-xs text-muted-foreground">
                Public link:{" "}
                <Link href={`/build/${build.public_slug}`} className="text-primary underline underline-offset-4">
                  {shareUrl}
                </Link>
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
    </main>
  );
}
