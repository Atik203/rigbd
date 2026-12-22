"use client";

import type { Intent } from "@rigbd/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { ProductImage } from "@/components/product-image";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  apiClient,
  getSession,
  type BuildView,
  type CartResult,
  type SwapOption,
} from "@/lib/api";
import { SLOT_KEYS } from "@/lib/builder";
import { emitCartChange } from "@/lib/cart-events";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

const USES = ["gaming", "editing", "coding", "office", "streaming", "3d", "general"] as const;
const USE_LABELS: Record<string, string> = {
  gaming: "Gaming",
  editing: "Video / photo editing",
  coding: "Coding / programming",
  office: "Office & study",
  streaming: "Live streaming",
  "3d": "3D / rendering",
  general: "General / everyday",
};
const MISSING_LABELS: Record<string, string> = {
  budgetBdt: "Budget",
  primaryUse: "Primary use",
  target: "Display target",
  brands: "Brands",
  formFactor: "Form factor",
};
const PROMPT_KEY = "rigbd.advisor.prompt";

interface ExtractResult {
  intent: Intent | null;
  provider: string;
  latencyMs: number;
  promptVersion: string;
  extractId: string | null;
  fallback: boolean;
  message?: string;
}

function itemOrder(slug: string): number {
  const idx = (SLOT_KEYS as readonly string[]).indexOf(slug);
  return idx < 0 ? 99 : idx;
}

export default function BuildAdvisorPage() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractInfo, setExtractInfo] = useState<ExtractResult | null>(null);
  const [budget, setBudget] = useState("");
  const [use, setUse] = useState<string>("gaming");
  const [target, setTarget] = useState("");
  const [brands, setBrands] = useState("");
  const [avoidBrands, setAvoidBrands] = useState("");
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
  const [added, setAdded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [authed, setAuthed] = useState<boolean | null>(null);

  const resultRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let cancelled = false;
    getSession().then((u) => {
      if (cancelled) return;
      setAuthed(Boolean(u));
      try {
        const saved = window.sessionStorage.getItem(PROMPT_KEY);
        if (saved) setText((cur) => cur || saved);
      } catch {
        /* ignore */
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function onTextChange(value: string) {
    setText(value);
    try {
      window.sessionStorage.setItem(PROMPT_KEY, value);
    } catch {
      /* ignore */
    }
  }

  function applyIntent(intent: Intent) {
    setBudget(intent.budgetBdt ? String(intent.budgetBdt) : "");
    setUse(intent.primaryUse ?? "general");
    setTarget(intent.target ?? "");
    setBrands(intent.brands.join(", "));
    setAvoidBrands(intent.avoidBrands.join(", "));
    setColor(intent.color ?? "");
    setFormFactor(intent.formFactor ?? "");
  }

  async function extract() {
    if (extracting) return;
    setExtracting(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiClient<ExtractResult>("/api/v1/builds/extract", {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      setExtractInfo(result);
      if (result.intent) applyIntent(result.intent);
      else setNotice(result.message ?? "Extraction unavailable — fill the guided form below.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Extraction failed";
      if (/login required|unauthorized/i.test(message)) setAuthed(false);
      setError(message);
    } finally {
      setExtracting(false);
    }
  }

  function currentIntent(): Intent {
    const budgetBdt = budget ? Number(budget) : null;
    return {
      budgetBdt,
      primaryUse: (USES.includes(use as (typeof USES)[number]) ? use : "general") as Intent["primaryUse"],
      target: target.trim() || null,
      brands: brands.split(",").map((b) => b.trim()).filter(Boolean),
      avoidBrands: avoidBrands.split(",").map((b) => b.trim()).filter(Boolean),
      formFactor: (formFactor || null) as Intent["formFactor"],
      color: color.trim() || null,
      notes: null,
      confidence: extractInfo?.intent?.confidence ?? 0.5,
      missingFields: budgetBdt ? [] : ["budgetBdt"],
    };
  }

  async function createBuild() {
    if (building) return;
    setBuilding(true);
    setError(null);
    setNotice(null);
    setAdded(false);
    try {
      const data = await apiClient<{ build: BuildView }>("/api/v1/builds", {
        method: "POST",
        body: JSON.stringify({
          intent: currentIntent(),
          promptText: text.trim() || undefined,
          extractId: extractInfo?.extractId ?? undefined,
        }),
      });
      setBuild(data.build);
      setSwapFor(null);
      setSwapOptions([]);
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Build failed";
      if (/login required|unauthorized/i.test(message)) setAuthed(false);
      setError(message);
      toast.error("Could not build your PC", { description: message });
    } finally {
      setBuilding(false);
    }
  }

  async function loadSwapOptions(category: string) {
    if (!build || busyCat) return;
    if (swapFor === category) {
      setSwapFor(null);
      return;
    }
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
      const msg = err instanceof Error ? err.message : "Could not load swap options";
      setError(msg);
      toast.error("Could not load swap options", { description: msg });
    } finally {
      setBusyCat(null);
    }
  }

  async function applySwap(category: string, productId: string) {
    if (!build || busyCat) return;
    setBusyCat(category);
    setError(null);
    setNotice(null);
    setAdded(false);
    try {
      const data = await apiClient<{ build: BuildView }>(`/api/v1/builds/${build.id}/swap`, {
        method: "POST",
        body: JSON.stringify({ category, productId }),
      });
      setBuild(data.build);
      setSwapFor(null);
      setSwapOptions([]);
      setNotice("Part swapped — RigCheck re-verified the build.");
      toast.success("Part swapped", { description: "RigCheck re-verified the whole build." });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Swap failed RigCheck";
      setError(msg);
      toast.error("Swap failed RigCheck", { description: msg });
    } finally {
      setBusyCat(null);
    }
  }

  async function addAllToCart() {
    if (!build || adding) return;
    setAdding(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiClient<{ cart: CartResult }>(`/api/v1/builds/${build.id}/add-to-cart`, { method: "POST" });
      emitCartChange(data.cart);
      setAdded(true);
      toast.success("Added to cart", {
        description: "Every part from this build is now in your cart.",
        action: { label: "View cart", onClick: () => router.push("/cart") },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not add build to cart";
      setError(msg);
      toast.error("Could not add to cart", { description: msg });
    } finally {
      setAdding(false);
    }
  }

  async function shareBuild() {
    if (!build) return;
    setError(null);
    try {
      const data = await apiClient<{ build: BuildView }>(`/api/v1/builds/${build.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPublic: true }),
      });
      setBuild(data.build);
      setNotice("Build is now public — copy the link below to share it.");
      toast.success("Build is now public", { description: "Copy the link below to share it." });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not share build";
      setError(msg);
      toast.error("Could not share build", { description: msg });
    }
  }

  async function copyShareLink() {
    if (!build?.public_slug || !build.is_public) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/build/${build.public_slug}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
      toast.success("Link copied", { description: "The public build URL is on your clipboard." });
    } catch {
      setError("Could not copy automatically — select the link and copy it.");
      toast.error("Could not copy link", { description: "Select the link and copy it." });
    }
  }

  const budgetNum = budget ? Number(budget) : null;
  const shareUrl =
    build?.public_slug && build.is_public && typeof window !== "undefined"
      ? `${window.location.origin}/build/${build.public_slug}`
      : null;
  const missingFields = extractInfo?.intent?.missingFields ?? [];
  const confidencePct = Math.round((extractInfo?.intent?.confidence ?? 0) * 100);
  const extractBusy = extracting;

  // ---- Result-derived state -------------------------------------------------
  const sortedItems = build ? [...build.items].sort((a, b) => itemOrder(a.category_slug) - itemOrder(b.category_slug)) : [];
  const totalNum = build ? Number(build.total_price) : 0;
  const buildBudget = build && typeof build.intent?.budgetBdt === "number" ? (build.intent.budgetBdt as number) : null;
  const overBudget = buildBudget !== null && totalNum > buildBudget;
  const check = build?.check;
  const issues = check?.summary.failed ?? 0;
  const missingParts = check?.missing?.length ?? 0;
  const canAddToCart = Boolean(build) && issues === 0 && missingParts === 0 && !adding;
  const addBlocker =
    issues > 0
      ? "Fix the RigCheck issue above before adding to cart."
      : missingParts > 0
        ? "This build is missing a required part."
        : null;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="tag text-primary">AI Build Advisor</p>
          <h1 className="mt-1 font-display text-4xl tracking-tight sm:text-5xl">Build Advisor</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Describe your dream PC in English, Bangla or Banglish — AI extracts the budget and requirements, you confirm them,
            and our deterministic RigCheck engine assembles a compatible build from in-stock parts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/pc-builder" prefetch={false} className={buttonVariants({ variant: "outline" })}>
            <GitBranch aria-hidden="true" /> Pick parts manually
          </Link>
          {authed ? (
            <Link href="/account/builds" prefetch={false} className={buttonVariants({ variant: "ghost" })}>
              My builds
            </Link>
          ) : null}
        </div>
      </div>

      {authed === false ? (
        <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[var(--radius)] border border-primary/40 bg-primary/10 px-4 py-3 text-sm">
          <Link href="/login?next=/build-advisor" className="font-semibold text-primary-ink underline underline-offset-4">
            Sign in
          </Link>
          <span>to extract intent with AI and build your PC. Your request text is kept in this tab while you sign in.</span>
        </p>
      ) : null}

      {/* Step 1 */}
      <section className="mt-6 rounded-[var(--radius)] border border-border-strong bg-card p-4 sm:p-5">
        <p className="tag text-primary">Step 1 of 3</p>
        <label className="mt-1.5 block text-base font-semibold" htmlFor="build-text">
          Describe your PC
        </label>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Budget, main use, brands, resolution, case colour or size — anything you care about, in your own words.
        </p>
        <textarea
          id="build-text"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          maxLength={2000}
          placeholder="e.g. ৪৫ হাজার টাকার মধ্যে অফিস আর লাইট গেমিং এর জন্য PC, white case"
          className="field mt-2.5 min-h-24"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {authed === false ? (
            <Link href="/login?next=/build-advisor" className={buttonVariants()}>
              <Sparkles aria-hidden="true" /> Sign in to extract intent
            </Link>
          ) : (
            <Button type="button" onClick={() => void extract()} disabled={extractBusy || text.trim().length < 3}>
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
          )}
          {extractInfo ? (
            extractInfo.fallback ? (
              <span className="text-xs text-muted-foreground">AI unavailable — continue with the guided form below.</span>
            ) : (
              <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                <span>Confidence</span>
                <span
                  className="h-1.5 w-24 overflow-hidden rounded-full border border-foreground/15 bg-muted"
                  role="img"
                  aria-label={`Extraction confidence ${confidencePct}%`}
                >
                  <span
                    className={cn("block h-full rounded-full", confidencePct >= 75 ? "bg-success" : confidencePct >= 50 ? "bg-warning" : "bg-destructive")}
                    style={{ width: `${Math.min(100, Math.max(0, confidencePct))}%` }}
                  />
                </span>
                <span className="tabular font-mono font-semibold text-foreground">{confidencePct}%</span>
              </span>
            )
          ) : null}
        </div>
        {missingFields.length ? (
          <p className="mt-2 rounded-[var(--radius)] border border-warning/50 bg-warning/10 px-3 py-2 text-sm text-foreground/90" role="status">
            <span className="font-semibold">Missing:</span> {missingFields.map((f) => MISSING_LABELS[f] ?? f).join(", ")} — fill{" "}
            {missingFields.length === 1 ? "it" : "them"} in below.
          </p>
        ) : null}
        {extractInfo?.intent && !extractInfo.fallback ? (
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>AI read: budget {extractInfo.intent.budgetBdt ? formatBDT(extractInfo.intent.budgetBdt) : "—"}</span>
            <span aria-hidden="true" className="text-primary">
              →
            </span>
            <span>use {extractInfo.intent.primaryUse ? (USE_LABELS[extractInfo.intent.primaryUse] ?? extractInfo.intent.primaryUse) : "—"}</span>
            <span aria-hidden="true" className="text-primary">
              →
            </span>
            <span>you confirm below (human in the loop)</span>
          </p>
        ) : null}
      </section>

      {/* Step 2 */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (budgetNum && authed !== false && !building) void createBuild();
        }}
        className="mt-5 rounded-[var(--radius)] border border-border-strong bg-card p-4 sm:p-5"
      >
        <p className="tag text-primary">Step 2 of 3</p>
        <h2 className="mt-1 text-base font-semibold">Edit anything the AI got wrong</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          The AI only extracts these fields — every part, price and compatibility check is deterministic code.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Budget (৳)
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="e.g. 120000"
              className="field"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Primary use
            <select value={use} onChange={(e) => setUse(e.target.value)} className="field">
              {USES.map((u) => (
                <option key={u} value={u}>
                  {USE_LABELS[u] ?? u}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Display target (optional)
            <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="1080p / 1440p / 4K" className="field" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Preferred brands (comma separated)
            <input value={brands} onChange={(e) => setBrands(e.target.value)} placeholder="NVIDIA, AMD, Intel…" className="field" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Avoid brands (comma separated)
            <input value={avoidBrands} onChange={(e) => setAvoidBrands(e.target.value)} placeholder="e.g. Intel" className="field" />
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
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Case colour preference
            <input value={color} onChange={(e) => setColor(e.target.value)} placeholder="White / Black" className="field" />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {authed === false ? (
            <Link href="/login?next=/build-advisor" className={buttonVariants({ size: "lg" })}>
              Sign in to build your PC <ArrowRight aria-hidden="true" />
            </Link>
          ) : (
            <Button type="submit" disabled={building || !budgetNum} size="lg">
              {building ? (
                <>
                  <LoaderCircle aria-hidden="true" className="animate-spin" /> Building…
                </>
              ) : (
                "Build my PC"
              )}
            </Button>
          )}
          {!budgetNum && authed ? <p className="text-xs text-muted-foreground">Set a budget to enable building.</p> : null}
        </div>
      </form>

      <div aria-live="polite" className="mt-4 flex flex-col gap-2 empty:hidden">
        {error ? (
          <p role="alert" className="flex items-start gap-2 rounded-[var(--radius)] border border-destructive/50 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="rounded-[var(--radius)] border border-success/50 bg-success/10 px-3 py-2.5 text-sm text-foreground">
            {notice}
          </p>
        ) : null}
      </div>

      {/* Step 3 */}
      {build ? (
        <section ref={resultRef} className="mt-8 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="tag text-primary">Step 3 of 3</p>
              <h2 className="mt-1 font-display text-3xl tracking-tight sm:text-4xl">Your build sheet</h2>
            </div>
            {issues > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/50 bg-destructive/10 px-3 py-1 text-xs font-semibold text-destructive">
                <AlertTriangle className="size-4" aria-hidden="true" /> {issues} RigCheck issue{issues === 1 ? "" : "s"} need attention
              </span>
            ) : missingParts > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/50 bg-warning/10 px-3 py-1 text-xs font-semibold text-foreground">
                <AlertTriangle className="size-4" aria-hidden="true" /> {missingParts} part{missingParts === 1 ? "" : "s"} missing
              </span>
            ) : build.warnings?.length ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/50 bg-warning/10 px-3 py-1 text-xs font-semibold text-foreground">
                <ShieldCheck className="size-4" aria-hidden="true" /> RigCheck passed · with advisor notes
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/50 bg-success/10 px-3 py-1 text-xs font-semibold text-success">
                <ShieldCheck className="size-4" aria-hidden="true" /> RigCheck passed
              </span>
            )}
          </div>

          <div className="mt-4 rounded-[var(--radius)] border border-border-strong bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="tag text-muted-foreground">Total</p>
                <p className="tabular mt-1 font-mono text-3xl font-bold leading-none">{formatBDT(build.total_price)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {sortedItems.length} part{sortedItems.length === 1 ? "" : "s"}
                  {buildBudget ? ` · budget ${formatBDT(buildBudget)}` : ""}
                </p>
              </div>
              <dl className="flex flex-wrap gap-2">
                {check && check.estimatedWattage > 0 ? (
                  <div className="rounded-[var(--radius-control)] border border-border bg-background/60 px-3 py-2">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Est. load</dt>
                    <dd className="tabular font-mono text-sm font-bold">{check.estimatedWattage} W</dd>
                  </div>
                ) : null}
                {check && check.recommendedPsuW > 0 ? (
                  <div className="rounded-[var(--radius-control)] border border-border bg-background/60 px-3 py-2">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">PSU target</dt>
                    <dd className="tabular font-mono text-sm font-bold">{check.recommendedPsuW} W</dd>
                  </div>
                ) : null}
              </dl>
            </div>

            {buildBudget ? (
              <div className="mt-3">
                <div
                  className="h-2.5 w-full overflow-hidden rounded-full border border-foreground/20 bg-muted"
                  role="img"
                  aria-label={`${formatBDT(totalNum)} of ${formatBDT(buildBudget)} budget`}
                >
                  <div
                    className={cn(
                      "h-full transition-[width] duration-500",
                      overBudget ? "bg-destructive" : totalNum / buildBudget > 0.95 ? "bg-warning" : "bg-success",
                    )}
                    style={{ width: `${Math.min(100, (totalNum / buildBudget) * 100)}%` }}
                  />
                </div>
                <p className={cn("mt-1 text-xs", overBudget ? "font-medium text-destructive" : "text-muted-foreground")}>
                  {overBudget
                    ? `${formatBDT(totalNum - buildBudget)} over the ${formatBDT(buildBudget)} budget`
                    : `Uses ${Math.round((totalNum / buildBudget) * 100)}% of your ${formatBDT(buildBudget)} budget (${formatBDT(buildBudget - totalNum)} left)`}
                </p>
              </div>
            ) : null}

            {build.warnings?.length ? (
              <ul className="mt-3 space-y-1 rounded-[var(--radius)] border border-warning/50 bg-warning/10 px-3 py-2.5 text-sm text-foreground/90">
                {build.warnings.map((w) => (
                  <li key={w} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {w}
                  </li>
                ))}
              </ul>
            ) : null}

            <ul className="mt-4 divide-y divide-foreground/15 border-y border-foreground/15">
              {sortedItems.map((item) => {
                const cat = item.category_slug;
                const isOpen = swapFor === cat;
                const busy = busyCat === cat;
                return (
                  <li key={item.id} className="py-3">
                    <div className="flex items-start gap-3">
                      <div className="relative hidden h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius)] border border-foreground/15 bg-white sm:block">
                        <ProductImage src={item.image_urls?.[0] ?? null} alt={item.product_name} sizes="64px" className="object-contain p-1" compact />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="tag text-primary">{item.category_name}</p>
                        <Link href={`/products/${item.product_slug}`} prefetch={false} className="mt-0.5 block text-sm font-semibold leading-snug hover:underline">
                          {item.product_name}
                        </Link>
                        {item.reason ? <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.reason}</p> : null}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="tabular font-mono text-sm font-bold">{formatBDT(item.price_snapshot)}</p>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="mt-1.5"
                          disabled={busy}
                          onClick={() => void loadSwapOptions(cat)}
                          aria-expanded={isOpen}
                        >
                          {busy ? (
                            <>
                              <LoaderCircle className="animate-spin" aria-hidden="true" /> Loading…
                            </>
                          ) : isOpen ? (
                            "Close"
                          ) : (
                            "Swap"
                          )}
                        </Button>
                      </div>
                    </div>

                    {isOpen ? (
                      <div className="mt-3 rounded-[var(--radius)] border border-dashed border-border-strong bg-background p-3">
                        <p className="text-xs font-semibold text-muted-foreground">Compatible alternatives for {item.category_name}</p>
                        {swapOptions.length === 0 ? (
                          <p className="mt-2 text-sm text-muted-foreground">No compatible alternatives in stock for this slot right now.</p>
                        ) : (
                          <ul className="mt-2 flex flex-col gap-2">
                            {swapOptions.map((o) => {
                              const blocked = Boolean(o.overBudget) || o.product.stock <= 0;
                              return (
                                <li key={o.product.id} className="flex flex-wrap items-center gap-2.5 rounded-[var(--radius-control)] border border-border bg-surface-1 p-2">
                                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-white">
                                    <ProductImage src={o.product.imageUrl} alt={o.product.name} sizes="48px" className="object-contain p-1" compact />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold" title={o.product.name}>
                                      {o.product.name}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">{o.why ?? o.product.reason ?? "Compatible with the rest of your build"}</p>
                                    {o.overBudget ? (
                                      <p className="mt-0.5 text-[11px] font-semibold text-destructive">
                                        Over budget by {formatBDT(o.overBudgetBy ?? 0)} — total would be {formatBDT(o.totalAfter ?? o.product.price)}
                                      </p>
                                    ) : null}
                                  </div>
                                  <div className="ml-auto flex shrink-0 items-center gap-2.5">
                                    <div className="text-right">
                                      <p className="tabular font-mono text-sm font-bold">{formatBDT(o.product.price)}</p>
                                      <p className={cn("tabular font-mono text-[11px] font-semibold", o.priceDelta > 0 ? "text-destructive" : "text-success")}>
                                        {o.priceDelta >= 0 ? "+" : "−"}
                                        {formatBDT(Math.abs(o.priceDelta))}
                                      </p>
                                    </div>
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={busy || blocked}
                                      onClick={() => void applySwap(cat, o.product.id)}
                                      title={o.overBudget ? "This part would exceed the build budget" : undefined}
                                    >
                                      {blocked ? (o.overBudget ? "Over budget" : "Unavailable") : (
                                        <>
                                          <Check aria-hidden="true" /> Use this
                                        </>
                                      )}
                                    </Button>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Button type="button" size="lg" onClick={() => void addAllToCart()} disabled={!canAddToCart || added}>
                {adding ? (
                  <>
                    <LoaderCircle className="animate-spin" aria-hidden="true" /> Adding…
                  </>
                ) : added ? (
                  <>
                    <CheckCircle2 aria-hidden="true" /> Added to cart
                  </>
                ) : (
                  "Add entire build to cart"
                )}
              </Button>
              <Link href="/cart" prefetch={false} className={buttonVariants({ size: "lg", variant: "outline" })}>
                View cart
              </Link>
              {build.public_slug ? (
                <Link href={`/pc-builder?remix=${build.public_slug}`} prefetch={false} className={buttonVariants({ size: "lg", variant: "outline" })}>
                  <GitBranch aria-hidden="true" /> Open in manual builder
                </Link>
              ) : null}
              {!build.is_public ? (
                <Button type="button" size="lg" variant="ghost" onClick={() => void shareBuild()}>
                  Make public &amp; share
                </Button>
              ) : null}
            </div>

            {addBlocker ? (
              <p className="mt-2 text-xs font-medium text-destructive">{addBlocker}</p>
            ) : added ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Every part is in your cart.{" "}
                <Link href="/cart" className="font-semibold text-primary-ink underline underline-offset-4">
                  Go to cart
                </Link>{" "}
                to choose delivery and pay.
              </p>
            ) : null}

            {build.is_public && shareUrl ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-border bg-background/60 px-3 py-2">
                <span className="text-xs text-muted-foreground">Public link:</span>
                <Link href={`/build/${build.public_slug}`} prefetch={false} className="min-w-0 flex-1 break-all font-mono text-xs text-primary-ink underline underline-offset-4">
                  {shareUrl}
                </Link>
                <Button type="button" size="sm" variant="outline" onClick={() => void copyShareLink()}>
                  {copied ? (
                    <>
                      <Check aria-hidden="true" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" /> Copy link
                    </>
                  )}
                </Button>
                <Link href={`/build/${build.public_slug}`} prefetch={false} className={buttonVariants({ size: "sm", variant: "ghost" })}>
                  <ExternalLink aria-hidden="true" /> Open page
                </Link>
              </div>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">
                Private build — only you can see it. Make it public to get a share link.{" "}
                <Link href="/account/builds" className="font-semibold text-primary-ink underline underline-offset-4">
                  Manage in My builds
                </Link>
              </p>
            )}
          </div>

          {check && check.checks.length ? (
            <div className="mt-4 rounded-[var(--radius)] border border-border bg-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">RigCheck summary</p>
              <ul className="mt-2 grid gap-x-5 gap-y-1.5 text-xs sm:grid-cols-2">
                {check.checks
                  .filter((c) => c.status !== "info")
                  .map((c) => (
                    <li key={c.id} className="flex items-start gap-1.5">
                      {c.status === "pass" ? (
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className={cn("mt-0.5 size-3.5 shrink-0", c.status === "fail" ? "text-destructive" : "text-muted-foreground")} aria-hidden="true" />
                      )}
                      <span className={cn(c.status === "fail" ? "font-medium text-destructive" : "text-muted-foreground")}>
                        <span className="tag mr-1 text-[10px]">{c.id}</span>
                        {c.message}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
