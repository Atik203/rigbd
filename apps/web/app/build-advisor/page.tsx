"use client";

import type { Intent } from "@rigbd/shared";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { apiClient, type BuildView, type SwapOption } from "@/lib/api";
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
    if (!build) return;
    setError(null);
    try {
      await apiClient(`/api/v1/builds/${build.id}/add-to-cart`, { method: "POST" });
      setNotice("Entire build added to cart.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add build to cart");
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
  const shareUrl = build?.public_slug ? `${typeof window !== "undefined" ? window.location.origin : ""}/build/${build.public_slug}` : null;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Build Advisor</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        Describe your dream PC in English, Bangla or Banglish — AI extracts the budget
        and requirements, you confirm them, and our deterministic RigCheck engine
        assembles a compatible build from in-stock parts. Demo prices are illustrative.
      </p>

      <section className="mt-6 rounded-lg border p-4">
        <label className="text-sm font-medium" htmlFor="build-text">Describe your build</label>
        <textarea
          id="build-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. ৪৫ হাজার টাকার মধ্যে অফিস আর লাইট গেমিং এর জন্য PC, white case"
          className="mt-2 min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={extract} disabled={extracting || text.trim().length < 3}>
            {extracting ? "Extracting…" : "Extract intent with AI"}
          </Button>
          {extractInfo ? (
            <span className="text-xs text-muted-foreground">
              Provider: {extractInfo.provider} · {extractInfo.model} ·{" "}
              {extractInfo.fallback ? "fallback to guided form" : `confidence ${Math.round((extractInfo.intent?.confidence ?? 0) * 100)}%`}
            </span>
          ) : null}
        </div>
        {extractInfo?.intent?.missingFields?.length ? (
          <p className="mt-2 text-sm text-amber-700">
            Missing: {extractInfo.intent.missingFields.join(", ")} — fill them in below.
          </p>
        ) : null}
      </section>

      <section className="mt-6 rounded-lg border p-4">
        <h2 className="font-semibold">Confirm your requirements</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Budget (৳)
            <input type="number" min={1} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 120000" className="mt-1 w-full rounded-md border bg-background px-3 py-2" />
          </label>
          <label className="text-sm">
            Primary use
            <select value={use} onChange={(e) => setUse(e.target.value)} className="mt-1 w-full rounded-md border bg-background px-3 py-2">
              {USES.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </label>
          <label className="text-sm">
            Target (optional)
            <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="1080p / 1440p / 4K" className="mt-1 w-full rounded-md border bg-background px-3 py-2" />
          </label>
          <label className="text-sm">
            Preferred brands (comma separated)
            <input value={brands} onChange={(e) => setBrands(e.target.value)} placeholder="NVIDIA, AMD, Intel…" className="mt-1 w-full rounded-md border bg-background px-3 py-2" />
          </label>
          <label className="text-sm">
            Color preference
            <input value={color} onChange={(e) => setColor(e.target.value)} placeholder="White / Black" className="mt-1 w-full rounded-md border bg-background px-3 py-2" />
          </label>
          <label className="text-sm">
            Form factor
            <select value={formFactor} onChange={(e) => setFormFactor(e.target.value)} className="mt-1 w-full rounded-md border bg-background px-3 py-2">
              <option value="">Any</option>
              <option value="ATX">ATX</option>
              <option value="mATX">mATX</option>
              <option value="ITX">ITX</option>
            </select>
          </label>
        </div>
        <Button onClick={createBuild} disabled={building || !budgetNum} size="lg" className="mt-4">
          {building ? "Building…" : "Build my PC"}
        </Button>
        {!budgetNum ? <p className="mt-2 text-xs text-muted-foreground">Set a budget to enable building.</p> : null}
      </section>

      {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}
      {notice ? <p className="mt-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}

      {build ? (
        <section className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-bold">Your build — {formatBDT(build.total_price)}</h2>
            <span className="rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              RigCheck passed
            </span>
          </div>
          {budgetNum ? (
            <div className="mt-3">
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, (Number(build.total_price) / budgetNum) * 100)}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatBDT(build.total_price)} of {formatBDT(budgetNum)} budget
              </p>
            </div>
          ) : null}
          {build.warnings?.length ? (
            <p className="mt-2 text-sm text-amber-700">{build.warnings.join(" · ")}</p>
          ) : null}

          <div className="mt-4 flex flex-col gap-3">
            {CATEGORY_ORDER.filter((c) => build.items.some((i) => i.category_slug === c)).map((cat) => {
              const item = build.items.find((i) => i.category_slug === cat)!;
              return (
                <div key={cat} className="rounded-lg border p-3">
                  <div className="flex items-start gap-3">
                    <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded bg-muted">
                      {item.image_urls?.[0] ? (
                        <Image src={item.image_urls[0]} alt={item.product_name} fill sizes="80px" className="object-cover" />
                      ) : null}
                    </div>
                    <div className="flex-1">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">{item.category_name}</p>
                      <Link href={`/products/${item.product_slug}`} className="font-medium hover:underline">
                        {item.product_name}
                      </Link>
                      {item.reason ? <p className="text-xs text-muted-foreground">{item.reason}</p> : null}
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">{formatBDT(item.price_snapshot)}</p>
                      <Button size="sm" variant="outline" className="mt-1" disabled={busyCat === cat} onClick={() => loadSwapOptions(cat)}>
                        {busyCat === cat ? "Loading…" : "Swap"}
                      </Button>
                    </div>
                  </div>
                  {swapFor === cat ? (
                    <div className="mt-3 border-t pt-3">
                      {swapOptions.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No compatible alternatives within budget.</p>
                      ) : (
                        <ul className="flex flex-col gap-1">
                          {swapOptions.map((o) => (
                            <li key={o.product.id} className="flex items-center justify-between gap-2 text-sm">
                              <span>{o.product.name}</span>
                              <span className="flex items-center gap-2">
                                <span>{formatBDT(o.product.price)} ({o.priceDelta >= 0 ? "+" : ""}{formatBDT(o.priceDelta).replace("৳-", "−৳")})</span>
                                <Button size="sm" disabled={busyCat === cat} onClick={() => applySwap(cat, o.product.id)}>
                                  Use this
                                </Button>
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button size="lg" onClick={addAllToCart}>Add entire build to cart</Button>
            <Link href="/cart" className="self-center text-sm underline">View cart</Link>
            {!build.is_public ? (
              <Button size="lg" variant="outline" onClick={shareBuild}>Make public &amp; share</Button>
            ) : null}
          </div>
          {shareUrl ? (
            <p className="mt-2 break-all text-sm text-muted-foreground">
              Public link: <Link href={`/build/${build.public_slug}`} className="underline">{shareUrl}</Link>
            </p>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
