import type { Intent } from "@rigbd/shared";

import { specList, specNum, specStr, totalOf, validateBuild, type BuildParts, type PartProduct } from "./rigcheck";

/**
 * Deterministic PC builder (beam search over ranked per-category pools).
 * No LLM involvement: intent in, verified parts out. Returns the best
 * within-budget combination, or the cheapest feasible combination flagged
 * over-budget. Throws when no compatible combination exists in the catalog.
 */

export interface BuildResult {
  items: BuildParts;
  total: number;
  reasons: Record<string, string>;
  warnings: string[];
}

const COMPONENT_CATS = ["processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"] as const;

function brandScore(p: PartProduct, intent: Intent): number {
  const brand = (p.brand ?? "").toLowerCase();
  let score = 0;
  for (const b of intent.brands) if (brand && brand.includes(b.toLowerCase())) score += 30;
  for (const b of intent.avoidBrands) if (brand && brand.includes(b.toLowerCase())) score -= 30;
  return score;
}

export function scoreCandidate(cat: string, p: PartProduct, intent: Intent): number {
  let s = brandScore(p, intent);
  if (cat === "processor") s += (specNum(p, "cores") ?? 0) * 8 + p.price / 5000;
  else if (cat === "graphics-card") s += (specNum(p, "vram_gb") ?? 0) * 10 + p.price / 10000;
  else if (cat === "ram") s += (specNum(p, "capacity_gb") ?? 0) * 2 + (specNum(p, "speed_mhz") ?? 0) / 100;
  else if (cat === "motherboard") s += (specNum(p, "m2_slots") ?? 0) * 5 + (p.specs["wifi"] ? 10 : 0);
  else if (cat === "storage") s += (specNum(p, "capacity_gb") ?? 0) / 100 + (specStr(p, "kind")?.includes("nvme") ? 15 : 0);
  else if (cat === "psu") s += (specNum(p, "wattage") ?? 0) / 100;
  else if (cat === "case") {
    if (intent.color && specStr(p, "color")?.toLowerCase() === intent.color.toLowerCase()) s += 20;
    if (specList(p, "radiator_support").map(Number).includes(360)) s += 5;
  } else if (cat === "cooler") {
    s += specStr(p, "kind")?.toLowerCase() === "aio" ? 10 : 0;
  }
  return s;
}

function rankPool(pool: PartProduct[], cat: string, intent: Intent): PartProduct[] {
  const scored = pool.map((p) => ({ p, s: scoreCandidate(cat, p, intent) }));
  scored.sort((a, b) => b.s - a.s || a.p.price - b.p.price);
  // Union of top-scored (performance) and cheapest (budget builds) candidates.
  const merged = new Map<string, PartProduct>();
  for (const { p } of [...scored.slice(0, 10), ...[...scored].sort((a, b) => a.p.price - b.p.price).slice(0, 10)]) {
    merged.set(p.id, p);
  }
  return [...merged.values()];
}

function normSocket(v: unknown): string | null {
  return typeof v === "string" ? v.toUpperCase().replace(/\s+/g, "") : null;
}

const FORM_RANK: Record<string, number> = { ITX: 1, MATX: 2, ATX: 3, EATX: 4 };
function normForm(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.toUpperCase().replace(/[\s-]/g, "");
  if (s.includes("EATX")) return "EATX";
  if (s.includes("MICROATX") || s === "MATX") return "MATX";
  if (s.includes("MINIITX") || s === "ITX") return "ITX";
  if (s.includes("ATX")) return "ATX";
  return null;
}

function partialCompatible(partial: BuildParts, cat: string, cand: PartProduct): boolean {
  const cpu = partial["processor"];
  const mobo = partial["motherboard"];
  const gpu = partial["graphics-card"];
  if (cat === "motherboard" && cpu) {
    return normSocket(cand.specs["socket"]) === normSocket(cpu.specs["socket"]);
  }
  if (cat === "ram" && mobo) {
    return specStr(cand, "type")?.toUpperCase() === specStr(mobo, "ram_type")?.toUpperCase();
  }
  if (cat === "storage" && mobo) {
    const kind = specStr(cand, "kind")?.toLowerCase() ?? "";
    if (kind.includes("nvme")) return (specNum(mobo, "m2_slots") ?? 0) >= 1;
    return (specNum(mobo, "sata_ports") ?? 0) >= 1;
  }
  if (cat === "case" && mobo) {
    const need = normForm(specStr(mobo, "form_factor"));
    const supported = specList(cand, "supported_form_factors").map(normForm).filter(Boolean) as string[];
    if (!need || !supported.length) return false;
    if (Math.max(...supported.map((f) => FORM_RANK[f] ?? 0)) < (FORM_RANK[need] ?? 99)) return false;
    if (gpu) {
      const len = specNum(gpu, "length_mm");
      const maxLen = specNum(cand, "max_gpu_length_mm");
      if (len === undefined || maxLen === undefined || len > maxLen) return false;
    }
    return true;
  }
  if (cat === "psu" && cpu) {
    const watt = specNum(cand, "wattage");
    if (watt === undefined) return false;
    const needed = Math.ceil(((specNum(cpu, "tdp_w") ?? 0) + (gpu ? specNum(gpu, "tdp_w") ?? 0 : 0)) * 1.4);
    const gpuMin = gpu ? specNum(gpu, "recommended_psu_w") : undefined;
    return watt >= needed && (gpuMin === undefined || watt >= gpuMin);
  }
  if (cat === "cooler" && cpu) {
    const cpuSocket = normSocket(cpu.specs["socket"]);
    const socks = specList(cand, "supported_sockets").map((s) => normSocket(s));
    if (!cpuSocket || !socks.includes(cpuSocket)) return false;
    const pcCase = partial["case"];
    if (pcCase) {
      if (specStr(cand, "kind")?.toLowerCase() === "aio") {
        const rad = specNum(cand, "radiator_mm");
        const supported = specList(pcCase, "radiator_support").map(Number);
        if (rad === undefined || (supported.length > 0 && !supported.includes(rad))) return false;
      } else {
        const h = specNum(cand, "height_mm");
        const maxH = specNum(pcCase, "max_cooler_height_mm");
        if (h === undefined || maxH === undefined || h > maxH) return false;
      }
    }
    return true;
  }
  return true;
}

interface Partial {
  items: BuildParts;
  total: number;
  score: number;
}

function runBeam(pools: Record<string, PartProduct[]>, stages: string[], intent: Intent, budgetCap: number | null, cheapest: boolean): Partial[] {
  let beam: Partial[] = [{ items: {}, total: 0, score: 0 }];
  for (const cat of stages) {
    const pool = pools[cat] ?? [];
    const next: Partial[] = [];
    for (const partial of beam) {
      for (const cand of pool) {
        const total = partial.total + cand.price;
        if (budgetCap !== null && total > budgetCap) continue;
        if (!partialCompatible(partial.items, cat, cand)) continue;
        const brandBonus = brandScore(cand, intent);
        next.push({ items: { ...partial.items, [cat]: cand }, total, score: partial.score + scoreCandidate(cat, cand, intent) - total / 50000 });
      }
    }
    if (!next.length) return [];
    next.sort((a, b) => (cheapest ? a.total - b.total : b.score - a.score));
    beam = next.slice(0, 24);
  }
  beam.sort((a, b) => (cheapest ? a.total - b.total : b.score - a.score));
  return beam;
}

function reasonsFor(items: BuildParts, intent: Intent): Record<string, string> {
  const reasons: Record<string, string> = {};
  const cpu = items["processor"];
  const mobo = items["motherboard"];
  const ram = items["ram"];
  const gpu = items["graphics-card"];
  const storage = items["storage"];
  const psu = items["psu"];
  const pcCase = items["case"];
  const cooler = items["cooler"];
  const brandNote = (p?: PartProduct) =>
    p && intent.brands.some((b) => (p.brand ?? "").toLowerCase().includes(b.toLowerCase()))
      ? " · matches your brand preference"
      : "";
  if (cpu) reasons["processor"] = `${specStr(cpu, "socket") ?? "CPU"} platform for ${intent.primaryUse ?? "general"} use${brandNote(cpu)}`;
  if (mobo) reasons["motherboard"] = `Socket/DDR matched to CPU and RAM (${specStr(mobo, "socket") ?? ""} ${specStr(mobo, "ram_type") ?? ""})${brandNote(mobo)}`;
  if (ram) reasons["ram"] = `${specStr(ram, "type") ?? ""} kit matched to motherboard`;
  if (gpu) reasons["graphics-card"] = `${specNum(gpu, "vram_gb") ?? "?"}GB graphics for ${intent.target ?? "your target"}${brandNote(gpu)}`;
  if (storage) reasons["storage"] = `${specNum(storage, "capacity_gb") ?? "?"}GB storage fits motherboard interfaces`;
  if (psu) reasons["psu"] = `${specNum(psu, "wattage") ?? "?"}W covers CPU+GPU load with headroom`;
  if (pcCase) reasons["case"] = `Fits ${specStr(mobo, "form_factor") ?? "your board"}${gpu ? ` and ${specNum(gpu, "length_mm") ?? "?"}mm GPU` : ""}`;
  if (cooler) reasons["cooler"] = `Supports ${specStr(cpu, "socket") ?? "your CPU socket"}`;
  else if (cpu?.specs["includes_cooler"] === true) reasons["processor"] += " · includes bundled cooler";
  return reasons;
}

export function buildPC(catalog: PartProduct[], intent: Intent): BuildResult {
  const byCat: Record<string, PartProduct[]> = {};
  for (const p of catalog) {
    if (p.stock <= 0) continue;
    (byCat[p.category] ??= []).push(p);
  }
  const pools: Record<string, PartProduct[]> = {};
  for (const cat of COMPONENT_CATS) pools[cat] = rankPool(byCat[cat] ?? [], cat, intent);

  const use = intent.primaryUse ?? "general";
  const requireGpu = ["gaming", "editing", "streaming", "3d"].includes(use);
  const stages = [
    "processor", "motherboard", "ram",
    ...(requireGpu ? ["graphics-card"] : []),
    "storage", "case", "psu",
    // cooler appended conditionally after seeing whether top CPUs bundle one;
    // beam treats it as required unless every complete cooler-less run validates.
    "cooler",
  ];

  const budget = intent.budgetBdt;
  const noCooler = stages.filter((s) => s !== "cooler");
  const pickValid = (list: Partial[], checkBudget: number | null): Partial | null => {
    for (const cand of list) {
      if (validateBuild(cand.items, { requireGpu, budgetBdt: checkBudget }).ok) return cand;
    }
    return null;
  };
  let best = pickValid(runBeam(pools, stages, intent, budget, false), budget)
    ?? pickValid(runBeam(pools, noCooler, intent, budget, false), budget);
  let overBudget = false;
  if (!best && budget != null) {
    best = pickValid(runBeam(pools, stages, intent, null, true), null)
      ?? pickValid(runBeam(pools, noCooler, intent, null, true), null);
    overBudget = best !== null && budget != null && best.total > budget;
  }
  if (!best) {
    throw new Error("No compatible build found in the current catalog for these requirements (try a higher budget or different preferences)");
  }
  const warnings: string[] = [];
  if (overBudget && budget != null) {
    warnings.push(`Closest feasible build is ৳${best.total - budget} over your ৳${budget} budget`);
  }
  if (!best.items["cooler"]) warnings.push("CPU includes a bundled cooler — no separate cooler selected");
  return {
    items: best.items,
    total: totalOf(best.items),
    reasons: reasonsFor(best.items, intent),
    warnings,
  };
}
