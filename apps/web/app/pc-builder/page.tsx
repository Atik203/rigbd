"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Copy,
  ExternalLink,
  FolderOpen,
  Globe2,
  LoaderCircle,
  Lock,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  X,
  Zap,
} from "lucide-react";

import { PartChooser } from "@/components/builder/part-chooser";
import { RigCheckPanel } from "@/components/builder/rigcheck-panel";
import { ProductImage } from "@/components/product-image";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient, getSession, type BuildView, type CartResult, type SessionUser } from "@/lib/api";
import { emitCartChange } from "@/lib/cart-events";
import {
  chooserItemToCheckItem,
  isMultiSlot,
  MAX_MULTI,
  partsToQuery,
  profileLabel,
  profileRequiresGpu,
  queryToParts,
  setSlotIds,
  SLOT_KEYS,
  SLOT_META,
  slotIds,
  USE_PROFILES,
  type BuilderCheckItem,
  type BuilderCheckResponse,
  type ChooserItem,
  type PartsSelection,
  type SlotKey,
} from "@/lib/builder";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

const DRAFT_KEY = "rigbd.pc-builder.v1";
const PROFILE_KEYS = new Set(USE_PROFILES.map((p) => p.value));
const REQUIRED_BASE: string[] = ["processor", "motherboard", "ram", "storage", "psu", "case"];

interface Draft {
  parts: PartsSelection;
  profile: string;
  budget: string;
  title: string;
}

function validId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 64;
}

/** Tolerant draft/remix sanitiser: multi slots accept a string (legacy) or up to MAX_MULTI IDs. */
function sanitizeParts(value: unknown): PartsSelection {
  const out: PartsSelection = {};
  if (!value || typeof value !== "object") return out;
  const record = value as Record<string, unknown>;
  for (const key of SLOT_KEYS) {
    const raw = record[key];
    if (isMultiSlot(key)) {
      const list = (Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : []).filter(validId).slice(0, MAX_MULTI);
      if (list.length) out[key] = list;
    } else if (validId(raw)) {
      out[key] = raw;
    }
  }
  return out;
}

function cacheKey(category: string, productId: string): string {
  return `${category}:${productId}`;
}

/** Compact count of every selected part, including additional RAM kits / storage drives. */
function countSelected(parts: PartsSelection): number {
  return SLOT_KEYS.reduce((count, key) => count + slotIds(parts, key).length, 0);
}

function slotIsRequired(key: SlotKey, check: BuilderCheckResponse | null, requireGpu: boolean): boolean {
  if (check) return check.required.includes(key);
  if (key === "cooler") return false;
  if (key === "graphics-card") return requireGpu;
  return REQUIRED_BASE.includes(key);
}

function guidanceFor(key: SlotKey, requireGpu: boolean): string {
  if (key === "graphics-card") {
    return requireGpu
      ? "Required for this use case — RigCheck checks its length against the case and its PSU recommendation."
      : "Optional for this use case — add one for gaming or GPU-accelerated work.";
  }
  return SLOT_META[key].guidance;
}

export default function PcBuilderPage() {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [parts, setParts] = useState<PartsSelection>({});
  const [profile, setProfile] = useState("general");
  const [budgetInput, setBudgetInput] = useState("");
  const [title, setTitle] = useState("");
  const [check, setCheck] = useState<BuilderCheckResponse | null>(null);
  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checkRetry, setCheckRetry] = useState(0);
  const [itemCache, setItemCache] = useState<Record<string, BuilderCheckItem>>({});
  const [chooser, setChooser] = useState<{ category: SlotKey; mode: "replace" | "add"; index: number } | null>(null);
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  const [savedBuild, setSavedBuild] = useState<BuildView | null>(null);
  const [busy, setBusy] = useState<"saving" | "adding" | "sharing" | null>(null);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);

  const seqRef = useRef(0);

  const requireGpu = profileRequiresGpu(profile);
  const budgetBdt = useMemo(() => {
    const digits = budgetInput.replace(/[^\d]/g, "");
    if (!digits) return null;
    const n = Number(digits);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  }, [budgetInput]);

  // ---- Bootstrap: session + draft from URL (?parts / ?remix / ?pin) or localStorage ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sessionPromise = getSession();
      const search = new URLSearchParams(window.location.search);
      const queryParts = search.get("parts");
      const remix = search.get("remix");
      const pin = search.get("pin");

      let initial: Draft = { parts: {}, profile: "general", budget: "", title: "" };
      try {
        const raw = window.localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<Draft>;
          if (parsed && typeof parsed === "object") {
            initial = {
              parts: sanitizeParts(parsed.parts),
              profile: typeof parsed.profile === "string" && PROFILE_KEYS.has(parsed.profile) ? parsed.profile : "general",
              budget: typeof parsed.budget === "string" && /^\d{0,9}$/.test(parsed.budget) ? parsed.budget : "",
              title: typeof parsed.title === "string" ? parsed.title.slice(0, 80) : "",
            };
          }
        }
      } catch {
        /* ignore unreadable draft */
      }
      if (queryParts) initial = { ...initial, parts: queryToParts(queryParts) };

      let nextNotice: string | null = null;
      if (remix) {
        try {
          const data = await apiClient<{ build: BuildView }>(`/api/v1/builds/${encodeURIComponent(remix)}`);
          const fromBuild: PartsSelection = {};
          for (const item of data.build.items) {
            if (!(SLOT_KEYS as readonly string[]).includes(item.category_slug)) continue;
            const cat = item.category_slug as SlotKey;
            const existing = slotIds(fromBuild, cat);
            fromBuild[cat] = isMultiSlot(cat) ? [...existing, item.product_id].slice(0, MAX_MULTI) : item.product_id;
          }
          const primary = typeof data.build.intent?.primaryUse === "string" ? data.build.intent.primaryUse : "";
          const intentBudget = data.build.intent?.budgetBdt;
          initial = {
            parts: fromBuild,
            profile: PROFILE_KEYS.has(primary) ? primary : "general",
            budget: typeof intentBudget === "number" && intentBudget > 0 ? String(Math.round(intentBudget)) : initial.budget,
            title: `${data.build.title ?? "Custom PC build"} remix`.slice(0, 80),
          };
          nextNotice = `Loaded “${data.build.title ?? "Custom PC build"}” into the builder. Change any part, save it as your own build, or add it straight to your cart.`;
        } catch (err) {
          if (!cancelled) setError(err instanceof Error ? err.message : "Could not load that build — starting with your draft instead.");
        }
      } else if (pin) {
        try {
          const data = await apiClient<{ product: { id: string; name: string; category_slug: string } }>(
            `/api/v1/products/${encodeURIComponent(pin)}`,
          );
          const cat = data.product.category_slug as SlotKey;
          if ((SLOT_KEYS as readonly string[]).includes(cat)) {
            // Pinning replaces the slot's primary part; existing additional RAM/storage entries are kept.
            const existing = slotIds(initial.parts, cat);
            const pinned = isMultiSlot(cat)
              ? [data.product.id, ...existing.slice(1).filter((id) => id !== data.product.id)].slice(0, MAX_MULTI)
              : [data.product.id];
            initial = {
              ...initial,
              parts: setSlotIds(initial.parts, cat, pinned),
              profile: cat === "graphics-card" ? "gaming" : initial.profile,
            };
            nextNotice = `Pinned ${data.product.name} into your build. Fill the remaining slots to run RigCheck.`;
          } else {
            nextNotice = "That product is not a PC component, so it cannot be pinned to the builder.";
          }
        } catch {
          if (!cancelled) setError("Could not find that product to pin — starting with your draft instead.");
        }
      }

      const sessionUser = await sessionPromise;
      if (cancelled) return;
      setUser(sessionUser);
      setParts(initial.parts);
      setProfile(initial.profile);
      setBudgetInput(initial.budget);
      setTitle(initial.title);
      if (nextNotice) setNotice(nextNotice);
      const q = partsToQuery(initial.parts);
      window.history.replaceState(null, "", `${window.location.pathname}${q ? `?parts=${q}` : ""}`);
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ---- Persist draft to localStorage + keep a shareable ?parts= query in the URL ----
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ parts, profile, budget: budgetInput, title } satisfies Draft));
    } catch {
      /* storage may be unavailable (private mode) — URL still keeps the draft */
    }
    const q = partsToQuery(parts);
    window.history.replaceState(null, "", `${window.location.pathname}${q ? `?parts=${q}` : ""}`);
  }, [hydrated, parts, profile, budgetInput, title]);

  // ---- Live RigCheck ----
  const requestCheck = useCallback(async (selection: PartsSelection, gpu: boolean, budget: number | null) => {
    const seq = ++seqRef.current;
    setChecking(true);
    setCheckError(null);
    try {
      const data = await apiClient<BuilderCheckResponse>("/api/v1/builds/check", {
        method: "POST",
        body: JSON.stringify({ items: selection, requireGpu: gpu, budgetBdt: budget }),
      });
      if (seq !== seqRef.current) return;
      if (data.unavailableIds.length) {
        // Parts were deactivated or removed since the draft was saved — drop them and re-check.
        const remove = new Set(data.unavailableIds);
        const nextParts: PartsSelection = {};
        for (const key of SLOT_KEYS) {
          const kept = slotIds(selection, key).filter((id) => !remove.has(id));
          if (kept.length) nextParts[key] = isMultiSlot(key) ? kept : kept[0];
        }
        setParts(nextParts);
        setChooser(null);
        setSavedBuild(null);
        setNotice("Some saved parts are no longer available and were removed. RigCheck is re-running.");
        toast.warning("Some parts are no longer available", { description: "They were removed from your draft — RigCheck is re-running." });
        return;
      }
      setCheck(data);
      const cache: Record<string, BuilderCheckItem> = {};
      for (const item of data.items) cache[cacheKey(item.category, item.productId)] = item;
      setItemCache(cache);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setCheckError(err instanceof Error ? err.message : "RigCheck is unavailable right now.");
    } finally {
      if (seq === seqRef.current) setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      void requestCheck(parts, requireGpu, budgetBdt);
    }, 140);
    return () => window.clearTimeout(timer);
  }, [hydrated, parts, requireGpu, budgetBdt, checkRetry, requestCheck]);

  // ---- Handlers ----
  function markDraftChanged() {
    if (savedBuild) setSavedBuild(null);
    setAdded(false);
    setCopied(false);
  }

  function handleProfileChange(value: string) {
    setProfile(value);
    markDraftChanged();
    setError(null);
    setNotice(null);
  }

  function handleBudgetChange(raw: string) {
    setBudgetInput(raw.replace(/[^\d]/g, "").slice(0, 9));
    markDraftChanged();
    setError(null);
  }

  function clearBudget() {
    setBudgetInput("");
    markDraftChanged();
  }

  function openChooser(category: SlotKey, mode: "replace" | "add" = "replace", index = 0) {
    setChooser({ category, mode, index });
  }

  function handleSelect(category: SlotKey, item: ChooserItem) {
    setParts((prev) => {
      const ids = slotIds(prev, category);
      if (!isMultiSlot(category)) return setSlotIds(prev, category, [item.id]);
      if (chooser?.category === category && chooser.mode === "add") {
        if (ids.length >= MAX_MULTI) return prev;
        return setSlotIds(prev, category, [...ids, item.id]);
      }
      // Replace the part at the target position (0 = primary kit/drive).
      const index = chooser?.category === category ? chooser.index : 0;
      if (!ids.length) return setSlotIds(prev, category, [item.id]);
      const next = [...ids];
      next[Math.min(index, ids.length - 1)] = item.id;
      return setSlotIds(prev, category, next);
    });
    setItemCache((prev) => ({ ...prev, [cacheKey(category, item.id)]: chooserItemToCheckItem(item) }));
    setChooser(null);
    markDraftChanged();
    setError(null);
    setNotice(null);
  }

  function handleRemove(category: SlotKey, index = 0) {
    setParts((prev) => {
      if (!isMultiSlot(category)) return setSlotIds(prev, category, []);
      // Removing the primary promotes the next kit/drive; removing an extra keeps the rest.
      const next = slotIds(prev, category).filter((_, i) => i !== index);
      return setSlotIds(prev, category, next);
    });
    setChooser(null);
    markDraftChanged();
    setError(null);
    setNotice(null);
  }

  function resetDraft() {
    setParts({});
    setItemCache({});
    setChooser(null);
    setProfile("general");
    setBudgetInput("");
    setTitle("");
    setSavedBuild(null);
    setCheck(null);
    setCheckError(null);
    setAdded(false);
    setCopied(false);
    setError(null);
    setNotice("Cleared the draft. Pick a processor to start a new build.");
    toast("Draft cleared", { description: "Pick a processor to start a new build." });
  }

  function manualPayload() {
    return {
      items: parts,
      title: title.trim() || undefined,
      isPublic: false,
      intentSummary: `${profileLabel(profile)} build`,
      requireGpu,
      budgetBdt,
    };
  }

  async function handleSave() {
    if (!canAct || busy) return;
    setBusy("saving");
    setError(null);
    setNotice(null);
    try {
      const data = await apiClient<{ build: BuildView }>("/api/v1/builds/manual", {
        method: "POST",
        body: JSON.stringify(manualPayload()),
      });
      setSavedBuild(data.build);
      if (data.build.title) setTitle(data.build.title);
      setNotice("Build saved. Make it public to share a link, or add every part to your cart.");
      toast.success("Build saved", { description: data.build.title ?? "Saved to My builds." });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save the build. Please try again.";
      setError(msg);
      toast.error("Could not save build", { description: msg });
    } finally {
      setBusy(null);
    }
  }

  async function handleAddToCart() {
    if (!canAct || busy || !user) return;
    setBusy("adding");
    setError(null);
    setNotice(null);
    try {
      let target = savedBuild;
      if (!target) {
        const created = await apiClient<{ build: BuildView }>("/api/v1/builds/manual", {
          method: "POST",
          body: JSON.stringify(manualPayload()),
        });
        target = created.build;
        setSavedBuild(target);
        if (target.title) setTitle(target.title);
      }
      const data = await apiClient<{ cart: CartResult }>(`/api/v1/builds/${target.id}/add-to-cart`, { method: "POST" });
      emitCartChange(data.cart);
      setAdded(true);
      toast.success("Added to cart", {
        description: "Every part in this build is now in your cart.",
        action: { label: "View cart", onClick: () => router.push("/cart") },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not add the build to your cart. Please try again.";
      setError(msg);
      toast.error("Could not add to cart", { description: msg });
    } finally {
      setBusy(null);
    }
  }

  async function handleTogglePublic() {
    if (!savedBuild || busy) return;
    setBusy("sharing");
    setError(null);
    setNotice(null);
    try {
      const data = await apiClient<{ build: BuildView }>(`/api/v1/builds/${savedBuild.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPublic: !savedBuild.is_public }),
      });
      setSavedBuild(data.build);
      if (data.build.is_public) setNotice("Build is now public — copy the link below to share it.");
      toast.success(data.build.is_public ? "Build is now public" : "Build is now private", {
        description: data.build.is_public ? "Copy the link to share it." : "Only you can see this build now.",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not change the build's visibility.";
      setError(msg);
      toast.error("Could not update visibility", { description: msg });
    } finally {
      setBusy(null);
    }
  }

  async function handleCopyLink() {
    if (!savedBuild?.public_slug || !savedBuild.is_public) return;
    const url = `${window.location.origin}/build/${savedBuild.public_slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
      toast.success("Link copied", { description: "The public build URL is on your clipboard." });
    } catch {
      setError("Could not copy automatically — select the link and copy it manually.");
      toast.error("Could not copy link", { description: "Select the link and copy it manually." });
    }
  }

  // ---- Derived state ----
  const canAct = Boolean(check?.ok) && !checking && !checkError && busy === null;
  const slotLabelFor = (key: string) => SLOT_META[key as SlotKey]?.label ?? key;
  let blocker: string | null = null;
  if (checkError) blocker = "RigCheck is unavailable right now — re-run it before adding to cart.";
  else if (checking && check) blocker = "Re-checking compatibility…";
  else if (!check) blocker = checking ? "Checking compatibility…" : "Select parts to run RigCheck.";
  else if (check.summary.failed > 0) {
    const first = check.checks.find((c) => c.status === "fail");
    blocker = `${check.summary.failed} RigCheck issue${check.summary.failed === 1 ? "" : "s"} to fix${first ? `: ${first.message}` : "."}`;
  } else if (check.missing.length > 0) blocker = `Still to choose: ${check.missing.map(slotLabelFor).join(", ")}.`;
  else if (checking) blocker = "Re-checking compatibility…";
  else if (!check.ok) blocker = "Resolve the RigCheck issues below to continue.";

  const currentQuery = partsToQuery(parts);
  const loginHref = `/login?next=${encodeURIComponent(currentQuery ? `/pc-builder?parts=${currentQuery}` : "/pc-builder")}`;
  const shareUrl =
    savedBuild?.is_public && savedBuild.public_slug && typeof window !== "undefined"
      ? `${window.location.origin}/build/${savedBuild.public_slug}`
      : null;
  const selectedItemCount = countSelected(parts);
  const filledRequiredCount = check?.required.filter((k) => slotIds(parts, k as SlotKey).length > 0).length ?? 0;
  const total = check?.total ?? 0;
  const budgetTotal = budgetBdt ?? 0;
  const overBudget = Boolean(budgetBdt && total > budgetBdt);
  const budgetPct = budgetBdt ? total / budgetBdt : 0;
  const rigStatus = checking
    ? "Checking RigCheck…"
    : !check
      ? "No check yet"
      : check.summary.failed > 0
        ? `${check.summary.failed} RigCheck issue${check.summary.failed === 1 ? "" : "s"}`
        : check.missing.length > 0
          ? `${check.missing.length} part${check.missing.length === 1 ? "" : "s"} still to choose`
          : check.ok
            ? "RigCheck passed"
            : "Review RigCheck";
  const rigStatusClass = checking
    ? "text-muted-foreground"
    : check?.ok
      ? "text-success"
      : check && (check.summary.failed > 0 || checkError)
        ? "text-destructive"
        : "text-muted-foreground";

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-8 sm:px-6 lg:pb-14">
      {/* Heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="tag text-primary">PC Builder</p>
          <h1 className="mt-1 font-display text-4xl tracking-tight sm:text-5xl">Build your own PC</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Pick each part one by one. RigCheck checks socket, memory, clearance, power, stock and budget live as you go —
            then add the whole build to your cart in one go.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/build-advisor" prefetch={false} className={buttonVariants({ variant: "outline" })}>
            <Sparkles aria-hidden="true" /> Ask the AI advisor
          </Link>
          {user ? (
            <Link href="/account/builds" prefetch={false} className={buttonVariants({ variant: "ghost" })}>
              <FolderOpen aria-hidden="true" /> My builds
            </Link>
          ) : null}
        </div>
      </div>

      {/* Alerts */}
      <div aria-live="polite" className="mt-4 flex flex-col gap-2 empty:hidden">
        {error ? (
          <p role="alert" className="flex items-start gap-2 rounded-[var(--radius)] border border-destructive/50 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="flex items-start gap-2 rounded-[var(--radius)] border border-primary/40 bg-primary/10 px-3 py-2.5 text-sm text-foreground">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" /> {notice}
          </p>
        ) : null}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_350px] lg:items-start">
        {/* Left: profile, slots, RigCheck */}
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="profile-heading" className="rounded-[var(--radius-card)] border border-border bg-card p-4 sm:p-5">
            <p className="tag text-primary">Step 1</p>
            <h2 id="profile-heading" className="mt-0.5 text-base font-semibold">Tell us what this PC is for</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                Use case
                <select value={profile} onChange={(e) => handleProfileChange(e.target.value)} className="field">
                  {USE_PROFILES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                Budget (৳, optional)
                <span className="relative block">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={budgetInput}
                    onChange={(e) => handleBudgetChange(e.target.value)}
                    placeholder="e.g. 120000"
                    className="field"
                    style={{ paddingRight: "2.25rem" }}
                    aria-describedby="budget-hint"
                  />
                  {budgetInput ? (
                    <button
                      type="button"
                      onClick={clearBudget}
                      aria-label="Clear budget"
                      className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </span>
              </label>
            </div>
            <p id="budget-hint" className="mt-2 text-xs text-muted-foreground">
              {USE_PROFILES.find((p) => p.value === profile)?.hint}{" "}
              {budgetInput ? "RigCheck will flag the build if it goes over budget." : "Add a budget to let RigCheck watch the total."}
            </p>
          </section>

          <section aria-labelledby="parts-heading" className="rounded-[var(--radius-card)] border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="tag text-primary">Step 2</p>
                <h2 id="parts-heading" className="mt-0.5 text-base font-semibold">Choose your parts</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {selectedItemCount === 0
                    ? "Pick parts in any order — compatibility updates live."
                    : `${selectedItemCount} part${selectedItemCount === 1 ? "" : "s"} selected${check?.required.length ? ` · ${filledRequiredCount} of ${check.required.length} required slots filled` : ""}`}
                </p>
              </div>
              {currentQuery ? (
                resetArmed ? (
                  <span className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">Clear all parts?</span>
                    <button
                      type="button"
                      onClick={() => {
                        resetDraft();
                        setResetArmed(false);
                      }}
                      className="font-semibold text-destructive underline underline-offset-2"
                    >
                      Yes, clear
                    </button>
                    <button type="button" onClick={() => setResetArmed(false)} className="text-muted-foreground underline underline-offset-2">
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setResetArmed(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" /> Start over
                  </button>
                )
              ) : null}
            </div>

            <ol className="mt-4 flex flex-col gap-3">
              {SLOT_KEYS.map((key, index) => {
                const meta = SLOT_META[key];
                const ids = slotIds(parts, key);
                const multi = isMultiSlot(key);
                const primaryId = ids[0];
                const item = primaryId ? itemCache[cacheKey(key, primaryId)] : undefined;
                const required = slotIsRequired(key, check, requireGpu);
                const badgeClass = required
                  ? "border-primary/40 bg-primary/10 text-primary-ink"
                  : "border-border bg-surface-2 text-muted-foreground";
                const addLabel = key === "ram" ? "Add another memory kit" : "Add another storage drive";

                if (!primaryId) {
                  return (
                    <li key={key}>
                      <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius)] border border-dashed border-border-strong bg-background/40 p-3 sm:flex-nowrap sm:p-4">
                        <span className="tag flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface-1 text-[11px] text-muted-foreground">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold">{meta.label}</p>
                            <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", badgeClass)}>
                              {required ? "Required" : "Optional"}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">{guidanceFor(key, requireGpu)}</p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openChooser(key, "replace", 0)}
                          className="ml-auto shrink-0"
                          aria-label={`Choose ${meta.short}`}
                        >
                          <Plus aria-hidden="true" /> Choose {meta.short}
                        </Button>
                      </div>
                    </li>
                  );
                }

                return (
                  <li key={key}>
                    <div className="flex flex-wrap items-start gap-3 rounded-[var(--radius)] border border-border bg-surface-1 p-3 sm:flex-nowrap sm:gap-4 sm:p-4">
                      <Link
                        href={item?.slug ? `/products/${item.slug}` : "#"}
                        prefetch={false}
                        tabIndex={-1}
                        aria-hidden="true"
                        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-white sm:h-20 sm:w-20"
                      >
                        <ProductImage src={item?.imageUrl ?? null} alt={item?.name ?? meta.label} sizes="80px" className="object-contain p-1.5" compact />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="tag text-muted-foreground">{meta.label}</span>
                          <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", badgeClass)}>
                            {required ? "Required" : "Optional"}
                          </span>
                          {item && item.stock <= 0 ? <span className="text-[10px] font-bold uppercase tracking-wide text-destructive">Out of stock</span> : null}
                        </div>
                        {item ? (
                          <>
                            <Link
                              href={`/products/${item.slug ?? ""}`}
                              prefetch={false}
                              className="mt-0.5 block text-sm font-semibold leading-snug hover:underline sm:text-[0.95rem]"
                            >
                              {item.name}
                            </Link>
                            <p className="mt-0.5 text-xs text-muted-foreground">{item.reason}</p>
                            <div className="mt-1.5 flex items-center gap-2.5 sm:hidden">
                              <span className="tabular font-mono text-sm font-bold">{formatBDT(item.price)}</span>
                              <span className="text-[11px] text-muted-foreground">{item.stock > 0 ? "In stock" : "Out of stock"}</span>
                            </div>
                          </>
                        ) : (
                          <p className="mt-1 text-sm text-muted-foreground">Checking part details…</p>
                        )}
                      </div>
                      <div className="ml-auto flex shrink-0 flex-col items-end gap-1.5">
                        <p className="tabular hidden font-mono text-sm font-bold sm:block sm:text-base">{item ? formatBDT(item.price) : "…"}</p>
                        <p className="hidden text-[11px] text-muted-foreground sm:block">
                          {item ? (item.stock > 0 ? `${item.stock} in stock` : "Out of stock") : ""}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openChooser(key, "replace", 0)}
                            aria-label={`Change ${meta.short}`}
                          >
                            Change
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleRemove(key, 0)}
                            aria-label={multi && ids.length > 1 ? `Remove ${meta.label} and promote the next one` : `Remove ${meta.label}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted-foreground hover:border-destructive hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <X className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {multi && ids.slice(1).map((id, extraIndex) => {
                      const slotIndex = extraIndex + 1;
                      const extra = itemCache[cacheKey(key, id)];
                      return (
                        <div
                          key={`${key}-extra-${slotIndex}-${id}`}
                          className="mt-2 flex flex-wrap items-start gap-3 rounded-[var(--radius)] border border-border bg-surface-1 p-3 sm:ml-12 sm:flex-nowrap sm:gap-4 sm:p-4"
                        >
                          <Link
                            href={extra?.slug ? `/products/${extra.slug}` : "#"}
                            prefetch={false}
                            tabIndex={-1}
                            aria-hidden="true"
                            className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-white sm:h-16 sm:w-16"
                          >
                            <ProductImage src={extra?.imageUrl ?? null} alt={extra?.name ?? meta.label} sizes="64px" className="object-contain p-1.5" compact />
                          </Link>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="tag text-muted-foreground">
                                {meta.label} · additional {key === "ram" ? "kit" : "drive"} {slotIndex}
                              </span>
                              {extra && extra.stock <= 0 ? (
                                <span className="text-[10px] font-bold uppercase tracking-wide text-destructive">Out of stock</span>
                              ) : null}
                            </div>
                            {extra ? (
                              <>
                                <Link
                                  href={`/products/${extra.slug ?? ""}`}
                                  prefetch={false}
                                  className="mt-0.5 block text-sm font-semibold leading-snug hover:underline sm:text-[0.95rem]"
                                >
                                  {extra.name}
                                </Link>
                                <p className="mt-0.5 text-xs text-muted-foreground">{extra.reason}</p>
                                <div className="mt-1.5 flex items-center gap-2.5 sm:hidden">
                                  <span className="tabular font-mono text-sm font-bold">{formatBDT(extra.price)}</span>
                                  <span className="text-[11px] text-muted-foreground">{extra.stock > 0 ? "In stock" : "Out of stock"}</span>
                                </div>
                              </>
                            ) : (
                              <p className="mt-1 text-sm text-muted-foreground">Checking part details…</p>
                            )}
                          </div>
                          <div className="ml-auto flex shrink-0 flex-col items-end gap-1.5">
                            <p className="tabular hidden font-mono text-sm font-bold sm:block sm:text-base">{extra ? formatBDT(extra.price) : "…"}</p>
                            <p className="hidden text-[11px] text-muted-foreground sm:block">
                              {extra ? (extra.stock > 0 ? `${extra.stock} in stock` : "Out of stock") : ""}
                            </p>
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => openChooser(key, "replace", slotIndex)}
                                aria-label={`Change additional ${meta.short} ${slotIndex}`}
                              >
                                Change
                              </Button>
                              <button
                                type="button"
                                onClick={() => handleRemove(key, slotIndex)}
                                aria-label={`Remove additional ${meta.label} ${slotIndex}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted-foreground hover:border-destructive hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <X className="size-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {multi && ids.length > 0 && ids.length < MAX_MULTI ? (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 sm:ml-12">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openChooser(key, "add", ids.length)}
                          aria-label={addLabel}
                        >
                          <Plus aria-hidden="true" /> {addLabel}
                        </Button>
                        <span className="text-[11px] text-muted-foreground">
                          {key === "ram"
                            ? `${ids.length} of ${MAX_MULTI} kits — every kit must match the board's memory type.`
                            : `${ids.length} of ${MAX_MULTI} drives — RigCheck checks M.2 slots and SATA ports for all drives.`}
                        </span>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </section>

          <RigCheckPanel check={check} checking={checking} error={checkError} onRetry={() => setCheckRetry((n) => n + 1)} />
        </div>

        {/* Right: sticky summary */}
        <aside aria-label="Build summary" className="lg:sticky lg:top-24">
          <section className="rounded-[var(--radius-card)] border border-border-strong bg-card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="tag text-muted-foreground">Your build</p>
                <p className="tabular mt-1 font-mono text-3xl font-bold leading-none">{formatBDT(total)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {check ? `${check.itemCount} part${check.itemCount === 1 ? "" : "s"} selected` : "No parts yet"}
                  {check?.required.length ? ` · ${filledRequiredCount} of ${check.required.length} required` : ""}
                </p>
              </div>
              {checking || !check ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> Checking
                </span>
              ) : check.ok ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-success/50 bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success">
                  <ShieldCheck className="size-3.5" aria-hidden="true" /> RigCheck passed
                </span>
              ) : checkError ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/50 bg-destructive/10 px-2.5 py-1 text-[11px] font-semibold text-destructive">
                  <AlertTriangle className="size-3.5" aria-hidden="true" /> Check failed
                </span>
              ) : check.summary.failed > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/50 bg-destructive/10 px-2.5 py-1 text-[11px] font-semibold text-destructive">
                  <AlertTriangle className="size-3.5" aria-hidden="true" /> {check.summary.failed} issue{check.summary.failed === 1 ? "" : "s"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/50 bg-warning/10 px-2.5 py-1 text-[11px] font-semibold text-foreground">
                  <CircleDashed className="size-3.5" aria-hidden="true" /> {check.missing.length} to choose
                </span>
              )}
            </div>

            {budgetBdt ? (
              <div className="mt-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">Budget used</span>
                  <span className={cn("tabular font-mono font-semibold", overBudget ? "text-destructive" : "text-foreground")}>
                    {formatBDT(total)} / {formatBDT(budgetBdt)}
                  </span>
                </div>
                <div
                  className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full border border-foreground/15 bg-muted"
                  role="progressbar"
                  aria-label="Budget used"
                  aria-valuemin={0}
                  aria-valuemax={budgetTotal}
                  aria-valuenow={Math.min(total, budgetTotal)}
                >
                  <div
                    className={cn("h-full transition-[width] duration-300", overBudget ? "bg-destructive" : budgetPct > 0.95 ? "bg-warning" : "bg-success")}
                    style={{ width: `${Math.min(100, budgetPct * 100)}%` }}
                  />
                </div>
                <p className={cn("mt-1 text-[11px]", overBudget ? "font-medium text-destructive" : "text-muted-foreground")}>
                  {overBudget ? `${formatBDT(total - budgetTotal)} over your budget` : `${formatBDT(budgetTotal - total)} left in your budget`}
                </p>
              </div>
            ) : null}

            <dl className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-[var(--radius-control)] border border-border bg-background/60 px-3 py-2.5">
                <dt className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Zap className="size-3" aria-hidden="true" /> Estimated load
                </dt>
                <dd className="tabular mt-0.5 font-mono text-lg font-bold leading-none">{check && check.estimatedWattage > 0 ? `${check.estimatedWattage} W` : "—"}</dd>
              </div>
              <div className="rounded-[var(--radius-control)] border border-border bg-background/60 px-3 py-2.5">
                <dt className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <ShieldCheck className="size-3" aria-hidden="true" /> PSU target
                </dt>
                <dd className="tabular mt-0.5 font-mono text-lg font-bold leading-none">{check && check.recommendedPsuW > 0 ? `${check.recommendedPsuW} W` : "—"}</dd>
              </div>
            </dl>
            <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
              Estimate = (CPU + GPU TDP) × 1.4, or the GPU&apos;s recommended PSU when higher.
            </p>

            {!savedBuild ? (
              <label className="mt-4 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Build name <span className="font-normal normal-case">(optional)</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value.slice(0, 80))}
                  maxLength={80}
                  placeholder="e.g. My 1440p gaming rig"
                  className="field mt-1 text-sm font-normal normal-case tracking-normal"
                />
              </label>
            ) : null}

            {savedBuild ? (
              <div className="mt-4 rounded-[var(--radius)] border border-success/40 bg-success/10 p-3">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">Saved to your builds</p>
                    <p className="truncate text-xs text-muted-foreground">{savedBuild.title ?? "Custom PC build"}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Link href={`/build/${savedBuild.public_slug}`} prefetch={false} className={buttonVariants({ size: "sm", variant: "outline" })}>
                        <ExternalLink aria-hidden="true" /> View build
                      </Link>
                      <Button type="button" size="sm" variant="outline" onClick={() => void handleTogglePublic()} disabled={busy !== null}>
                        {savedBuild.is_public ? (
                          <>
                            <Lock aria-hidden="true" /> Make private
                          </>
                        ) : (
                          <>
                            <Globe2 aria-hidden="true" /> Make public
                          </>
                        )}
                      </Button>
                      {savedBuild.is_public ? (
                        <Button type="button" size="sm" variant="outline" onClick={() => void handleCopyLink()}>
                          <Copy aria-hidden="true" /> {copied ? "Copied!" : "Copy link"}
                        </Button>
                      ) : null}
                    </div>
                    {savedBuild.is_public && shareUrl ? (
                      <p className="mt-2 break-all rounded-[var(--radius-control)] border border-border bg-surface-1 px-2 py-1.5 font-mono text-[11px] text-muted-foreground">
                        {shareUrl}
                      </p>
                    ) : (
                      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                        Private — only you can see this build. Make it public to get a share link.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="mt-4 flex flex-col gap-2">
              {user === undefined ? (
                <Button size="lg" disabled>
                  <LoaderCircle className="animate-spin" aria-hidden="true" /> Loading…
                </Button>
              ) : user === null ? (
                <Link href={loginHref} className={cn(buttonVariants({ size: "lg" }), "w-full")}>
                  <ShoppingCart aria-hidden="true" /> Sign in to add all to cart
                </Link>
              ) : (
                <Button type="button" size="lg" onClick={() => void handleAddToCart()} disabled={!canAct || busy !== null}>
                  {busy === "adding" ? (
                    <>
                      <LoaderCircle className="animate-spin" aria-hidden="true" /> Adding…
                    </>
                  ) : (
                    <>
                      <ShoppingCart aria-hidden="true" /> Add all to cart
                    </>
                  )}
                </Button>
              )}
              {user === null ? (
                <Link href={loginHref} className={cn(buttonVariants({ size: "md", variant: "outline" }), "w-full")}>
                  <Save aria-hidden="true" /> Sign in to save build
                </Link>
              ) : savedBuild ? (
                <Link href="/account/builds" prefetch={false} className={cn(buttonVariants({ size: "md", variant: "outline" }), "w-full")}>
                  <FolderOpen aria-hidden="true" /> Manage in My builds
                </Link>
              ) : (
                <Button type="button" size="md" variant="outline" onClick={() => void handleSave()} disabled={!canAct || busy !== null} className="w-full">
                  {busy === "saving" ? (
                    <>
                      <LoaderCircle className="animate-spin" aria-hidden="true" /> Saving…
                    </>
                  ) : (
                    <>
                      <Save aria-hidden="true" /> Save build
                    </>
                  )}
                </Button>
              )}
            </div>

            {user === null ? (
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                Your parts stay in this browser and in the page URL, so you can sign in and continue exactly where you left off.
              </p>
            ) : null}

            {user && blocker ? (
              <p role="status" className="mt-2.5 rounded-[var(--radius-control)] border border-warning/50 bg-warning/10 px-3 py-2 text-xs leading-relaxed text-foreground/90">
                {blocker}
              </p>
            ) : null}

            {added ? (
              <div className="mt-3 flex items-start gap-2 rounded-[var(--radius-control)] border border-success/50 bg-success/10 px-3 py-2 text-xs text-foreground">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                <p>
                  All parts were added to your cart.{" "}
                  <Link href="/cart" className="font-semibold text-primary-ink underline underline-offset-4">
                    View cart
                  </Link>
                </p>
              </div>
            ) : null}
          </section>
        </aside>
      </div>

      {chooser ? (
        <PartChooser
          key={`${chooser.category}:${chooser.mode}:${chooser.index}`}
          category={chooser.category}
          selected={parts}
          requireGpu={requireGpu}
          hasCurrent={chooser.mode === "replace" && Boolean(slotIds(parts, chooser.category)[chooser.index])}
          mode={chooser.mode}
          slotIndex={chooser.index}
          onClose={() => setChooser(null)}
          onSelect={handleSelect}
        />
      ) : null}

      {/* Mobile sticky bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border-strong bg-surface-1/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_28px_-20px_rgb(0_0_0/0.55)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="tabular font-mono text-lg font-bold leading-none">{formatBDT(total)}</p>
            <p className={cn("mt-0.5 truncate text-[11px] font-medium", rigStatusClass)}>{rigStatus}</p>
            {user && blocker ? <p className="truncate text-[10px] text-muted-foreground">{blocker}</p> : null}
          </div>
          {user === undefined ? (
            <Button disabled className="shrink-0">
              <LoaderCircle className="animate-spin" aria-hidden="true" /> Loading
            </Button>
          ) : user === null ? (
            <Link href={loginHref} className={cn(buttonVariants({ size: "md" }), "shrink-0")}>
              Sign in to add
            </Link>
          ) : (
            <Button type="button" onClick={() => void handleAddToCart()} disabled={!canAct || busy !== null} className="shrink-0">
              {busy === "adding" ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <ShoppingCart aria-hidden="true" />}
              Add to cart
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
