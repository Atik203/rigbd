import type { Intent } from "@rigbd/shared";

import { isInternalStorage, specList, specNum, specStr, totalOf, validateBuild, type BuildParts, type PartProduct } from "./rigcheck";

/**
 * Deterministic PC builder (beam search over budget-share-scored pools).
 * No LLM involvement: intent in, verified parts out.
 *
 * Scoring: each category gets a share of the budget based on primary use
 * (e.g. gaming ~38% GPU). A candidate scores on quality (0-100 normalised
 * within its pool) minus a penalty for overspending its share and a small
 * penalty for leaving budget unused. Preferences add bonuses.
 * Hard constraints are enforced by RigCheck (validateBuild) - never by score.
 */

export interface BuildResult {
  items: BuildParts;
  total: number;
  reasons: Record<string, string>;
  warnings: string[];
}

const COMPONENT_CATS = ["processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"] as const;

const SHARES_GPU: Record<string, Record<string, number>> = {
  gaming: { processor: 0.19, motherboard: 0.10, ram: 0.09, "graphics-card": 0.38, storage: 0.09, psu: 0.07, case: 0.05, cooler: 0.03 },
  editing: { processor: 0.21, motherboard: 0.10, ram: 0.12, "graphics-card": 0.28, storage: 0.13, psu: 0.07, case: 0.05, cooler: 0.04 },
  streaming: { processor: 0.24, motherboard: 0.10, ram: 0.10, "graphics-card": 0.30, storage: 0.09, psu: 0.07, case: 0.05, cooler: 0.05 },
  "3d": { processor: 0.22, motherboard: 0.10, ram: 0.12, "graphics-card": 0.32, storage: 0.10, psu: 0.07, case: 0.04, cooler: 0.03 },
};

const SHARES_NO_GPU: Record<string, Record<string, number>> = {
  office: { processor: 0.25, motherboard: 0.15, ram: 0.11, storage: 0.16, psu: 0.10, case: 0.11, cooler: 0.12 },
  coding: { processor: 0.28, motherboard: 0.14, ram: 0.12, storage: 0.16, psu: 0.10, case: 0.09, cooler: 0.11 },
  general: { processor: 0.27, motherboard: 0.14, ram: 0.12, storage: 0.15, psu: 0.10, case: 0.10, cooler: 0.12 },
};

function brandBonus(p: PartProduct, intent: Intent): number {
  const brand = (p.brand ?? "").toLowerCase();
  const text = `${p.name} ${specStr(p, "chipset") ?? ""} ${specStr(p, "socket") ?? ""}`.toLowerCase();
  let score = 0;
  for (const b of intent.brands) {
    const t = b.toLowerCase();
    if (brand.includes(t) || (t === "amd" && /(ryzen|radeon)/.test(text)) || (t === "intel" && /(core|intel)/.test(text))) {
      score += 25;
      break;
    }
  }
  for (const b of intent.avoidBrands) {
    if (brand.includes(b.toLowerCase())) score -= 90;
  }
  return score;
}

function gpuTier(p: PartProduct): number {
  const t = `${specStr(p, "chipset") ?? ""} ${p.name}`.toUpperCase();
  const tiers: Array<[RegExp, number]> = [
    [/RTX\s?5090/, 100],
    [/RTX\s?5080/, 92],
    [/RTX\s?5070\s?TI|RX\s?9070\s?XT|RX\s?7900\s?XT/, 80],
    [/RTX\s?5070|RX\s?9070|RX\s?7900\s?GRE|RX\s?7800\s?XT/, 68],
    [/RTX\s?5060\s?TI|RX\s?9070\s?GRE|RX\s?7700\s?XT/, 56],
    [/RTX\s?5060|RTX\s?4060|RX\s?9060\s?XT|RX\s?7600/, 50],
    [/RTX\s?5050|RTX\s?3060|RTX\s?2060|ARC\s?A750|ARC\s?A580/, 40],
    [/RX\s?9050|ARC\s?A380|GTX\s?16[56]0/, 32],
    [/RX\s?580|RX\s?570|RX\s?550/, 22],
    [/GT\s?730|GT\s?710|GT\s?1030|GT\s?240|R7\s?350|R5\s?240/, 5],
  ];
  for (const [re, v] of tiers) if (re.test(t)) return v;
  return 25;
}

function effTier(p: PartProduct): number {
  const e = (specStr(p, "efficiency") ?? "").toLowerCase();
  if (e.includes("titanium")) return 100;
  if (e.includes("platinum")) return 85;
  if (e.includes("gold")) return 70;
  if (e.includes("silver")) return 55;
  if (e.includes("bronze")) return 45;
  return 25;
}

function qualityFor(cat: string, p: PartProduct, intent: Intent): number {
  switch (cat) {
    case "processor": {
      const cores = specNum(p, "cores") ?? 4;
      const threads = specNum(p, "threads") ?? cores;
      const tdp = specNum(p, "tdp_w") ?? 65;
      const eff = tdp <= 65 ? 8 : tdp >= 125 ? -4 : 0;
      const igpu = p.specs["includes_cooler"] ? 2 : 0;
      return cores * 5 + threads * 1.5 + eff + igpu;
    }
    case "graphics-card": {
      const vram = specNum(p, "vram_gb") ?? 0;
      const text = `${specStr(p, "chipset") ?? ""} ${p.name}`.toLowerCase();
      let brandHits = 0;
      if (intent.brands.some((b) => /nvidia/i.test(b)) && /geforce|rtx|gtx/.test(text)) brandHits += 25;
      if (intent.brands.some((b) => /radeon/i.test(b)) && /radeon|\brx\b/.test(text)) brandHits += 25;
      if (intent.brands.some((b) => /intel/i.test(b)) && /\barc\b/.test(text)) brandHits += 15;
      return gpuTier(p) + vram * 2.5 + brandHits;
    }
    case "ram": {
      const cap = specNum(p, "capacity_gb") ?? 0;
      const speed = specNum(p, "speed_mhz") ?? 0;
      const type = (specStr(p, "type") ?? "").toUpperCase();
      const gen = type === "DDR5" ? 12 : type === "DDR4" ? 4 : 0;
      return cap * 3 + speed / 200 + gen;
    }
    case "storage": {
      const kind = (specStr(p, "kind") ?? "").toLowerCase();
      const base = kind === "nvme_ssd" ? 50 : kind === "sata_ssd" ? 30 : 10;
      const cap = specNum(p, "capacity_gb") ?? 0;
      return base + Math.min(60, (cap / 1024) * 40);
    }
    case "motherboard": {
      const m2 = specNum(p, "m2_slots") ?? 0;
      const wifi = p.specs["wifi"] ? 8 : 0;
      const form = (specStr(p, "form_factor") ?? "").toUpperCase();
      const formB = form.includes("ATX") ? 6 : form.includes("MATX") ? 4 : 2;
      return 40 + m2 * 6 + wifi + formB;
    }
    case "psu": {
      const mod = p.specs["modular"] ? 6 : 0;
      return effTier(p) + mod;
    }
    case "case": {
      let q = 50;
      if (intent.color && (specStr(p, "color") ?? "").toLowerCase() === intent.color.toLowerCase()) q += 25;
      if (specList(p, "radiator_support").map(Number).includes(360)) q += 6;
      const forms = specList(p, "supported_form_factors").length;
      if (forms >= 3) q += 3;
      return q;
    }
    case "cooler": {
      const kind = (specStr(p, "kind") ?? "").toLowerCase();
      if (kind === "aio") {
        const rad = specNum(p, "radiator_mm") ?? 0;
        return 55 + (rad >= 360 ? 15 : rad >= 240 ? 10 : 5);
      }
      return 45 + Math.min(20, (specNum(p, "height_mm") ?? 0) / 8);
    }
    default:
      return 50;
  }
}

/** Heuristic from model naming: does this CPU have integrated graphics? */
export function hasIgpu(p: PartProduct): boolean {
  const name = p.name;
  if (/(^|[^a-z])(ryzen|athlon)/i.test(name)) {
    return /(\d{3,4}\s?(G|GT|GE)\b|with radeon|radeon graphics|vega)/i.test(name);
  }
  if (/intel|core|pentium|celeron|ultra/i.test(name)) {
    return !/(KF|F)\b/.test(name.replace(/intel/gi, ""));
  }
  return false;
}

function gpuBrandFilter(intent: Intent): RegExp | null {
  const toks = intent.brands.map((b) => b.toLowerCase());
  if (toks.some((t) => /nvidia|geforce|rtx|gtx/.test(t))) return /geforce|rtx|gtx/i;
  if (toks.some((t) => /radeon/.test(t))) return /radeon/i;
  if (toks.some((t) => /\barc\b/.test(t))) return /\barc\b/i;
  return null;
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

function runBeam(
  pools: Record<string, PartProduct[]>,
  stages: string[],
  intent: Intent,
  budgetCap: number | null,
  cheapest: boolean,
  budgetRef: number,
  shares: Record<string, number>,
): Partial[] {
  // per-candidate score using budget-share targets and pool-normalised quality
  const scores: Record<string, Map<string, number>> = {};
  for (const cat of stages) {
    const pool = pools[cat] ?? [];
    const qs = pool.map((p) => qualityFor(cat, p, intent));
    const qmax = Math.max(1, ...qs);
    const share = shares[cat] ?? 0.05;
    const target = Math.max(1, share * budgetRef);
    const map = new Map<string, number>();
    pool.forEach((p, i) => {
      const ratio = p.price / target;
      let s = 100 * (qs[i] / qmax);
      s += ratio > 1 ? -70 * (ratio - 1) : -18 * (1 - ratio);
      s += brandBonus(p, intent);
      map.set(p.id, s);
    });
    scores[cat] = map;
  }

  let beam: Partial[] = [{ items: {}, total: 0, score: 0 }];
  for (const cat of stages) {
    const pool = pools[cat] ?? [];
    const next: Partial[] = [];
    for (const partial of beam) {
      for (const cand of pool) {
        const total = partial.total + cand.price;
        if (budgetCap !== null && total > budgetCap) continue;
        if (!partialCompatible(partial.items, cat, cand)) continue;
        next.push({
          items: { ...partial.items, [cat]: cand },
          total,
          score: partial.score + (scores[cat].get(cand.id) ?? 0),
        });
      }
    }
    if (!next.length) return [];
    next.sort((a, b) => (cheapest ? a.total - b.total : b.score - a.score));
    beam = next.slice(0, 28);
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
  const chipset = specStr(gpu, "chipset") ?? "";
  if (cpu) reasons["processor"] = `${specNum(cpu, "cores") ?? "?"} cores · ${specStr(cpu, "socket") ?? "—"} platform for ${intent.primaryUse ?? "general"} use`;
  if (mobo) reasons["motherboard"] = `Socket and memory matched to CPU + RAM (${specStr(mobo, "socket") ?? ""} ${specStr(mobo, "ram_type") ?? ""})`;
  if (ram) reasons["ram"] = `${specNum(ram, "capacity_gb") ?? "?"}GB ${specStr(ram, "type") ?? ""} ${specNum(ram, "speed_mhz") ?? ""}MHz`;
  if (gpu) reasons["graphics-card"] = `${specNum(gpu, "vram_gb") ?? "?"}GB ${chipset || "GPU"} for ${intent.target ?? "your target"}${intent.brands.length ? ` · matches ${intent.brands.join("/")} preference` : ""}`;
  if (storage) reasons["storage"] = `${specNum(storage, "capacity_gb") ?? "?"}GB ${specStr(storage, "kind") === "nvme_ssd" ? "NVMe SSD" : specStr(storage, "kind") === "hdd" ? "HDD" : "SSD"} fits motherboard interfaces`;
  if (psu) reasons["psu"] = `${specNum(psu, "wattage") ?? "?"}W ${specStr(psu, "efficiency") ?? ""} covers CPU+GPU load with headroom`;
  if (pcCase) reasons["case"] = `Fits ${specStr(mobo, "form_factor") ?? "your board"}${gpu ? ` and ${specNum(gpu, "length_mm") ?? "?"}mm GPU` : ""}`;
  if (cooler) reasons["cooler"] = `${specStr(cooler, "kind") === "aio" ? "Liquid AIO" : "Air cooler"} for ${specStr(cpu, "socket") ?? "your CPU socket"}`;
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
  for (const cat of COMPONENT_CATS) pools[cat] = [...(byCat[cat] ?? [])];
  // External/portable USB drives are catalog products but never builder storage.
  pools["storage"] = (pools["storage"] ?? []).filter(isInternalStorage);

  const warnings: string[] = [];
  const use = intent.primaryUse ?? "general";
  const requireGpu = ["gaming", "editing", "streaming", "3d"].includes(use);

  // GPU brand enforcement ("NVIDIA only", "Radeon", "Arc")
  if (requireGpu) {
    const filter = gpuBrandFilter(intent);
    if (filter && pools["graphics-card"].length) {
      const filtered = pools["graphics-card"].filter((p) => filter.test(`${p.name} ${specStr(p, "chipset") ?? ""}`));
      if (filtered.length) {
        pools["graphics-card"] = filtered;
      } else {
        warnings.push(`No ${intent.brands.join("/")} GPU is in stock — showing the closest alternative.`);
      }
    }
  }
  // No-GPU builds (office/coding/general) need a CPU with integrated graphics
  if (!requireGpu) {
    const igpu = pools["processor"].filter(hasIgpu);
    if (igpu.length) pools["processor"] = igpu;
  }
  // Motherboard form-factor preference (soft filter when matches exist)
  if (intent.formFactor) {
    const want = intent.formFactor === "mATX" ? "MATX" : intent.formFactor.toUpperCase();
    const matches = pools["motherboard"].filter((p) => normForm(specStr(p, "form_factor")) === want);
    if (matches.length) pools["motherboard"] = matches;
  }

  const shares = requireGpu
    ? (SHARES_GPU[use] ?? SHARES_GPU.gaming)
    : (SHARES_NO_GPU[use] ?? SHARES_NO_GPU.general);
  const budgetRef = intent.budgetBdt ?? 100000;
  const budgetCap = intent.budgetBdt ?? null;

  const stages = [
    "processor", "motherboard", "ram",
    ...(requireGpu ? ["graphics-card"] : []),
    "storage", "case", "psu", "cooler",
  ];
  const noCooler = stages.filter((s) => s !== "cooler");
  const pickValid = (list: Partial[], checkBudget: number | null): Partial | null => {
    for (const cand of list) {
      if (validateBuild(cand.items, { requireGpu, budgetBdt: checkBudget }).ok) return cand;
    }
    return null;
  };

  let best = pickValid(runBeam(pools, stages, intent, budgetCap, false, budgetRef, shares), budgetCap)
    ?? pickValid(runBeam(pools, noCooler, intent, budgetCap, false, budgetRef, shares), budgetCap);
  let overBudget = false;
  if (!best && budgetCap != null) {
    best = pickValid(runBeam(pools, stages, intent, null, true, budgetRef, shares), null)
      ?? pickValid(runBeam(pools, noCooler, intent, null, true, budgetRef, shares), null);
    overBudget = best !== null && best.total > budgetCap;
  }
  if (!best) {
    throw new Error("No compatible build found in the current catalog for these requirements (try a higher budget or different preferences)");
  }
  if (overBudget) {
    warnings.push(`Closest feasible build is ৳${best.total - (budgetCap ?? 0)} over your ৳${budgetCap} budget`);
  }
  if (!best.items["cooler"]) warnings.push("CPU includes a bundled cooler — no separate cooler selected");
  const gpu = best.items["graphics-card"];
  if (gpu) {
    const chipset = specStr(gpu, "chipset") ?? "";
    const wanted = intent.brands.filter((b) => /nvidia|geforce|rtx|gtx|radeon|arc/i.test(b));
    if (wanted.some((w) => /nvidia|geforce|rtx|gtx/i.test(w)) && !/geforce|rtx|gtx/i.test(`${chipset} ${gpu.name}`)) {
      warnings.push("GPU does not match your brand preference (no matching in-stock GPU fit the budget).");
    }
  }
  return {
    items: best.items,
    total: totalOf(best.items),
    reasons: reasonsFor(best.items, intent),
    warnings,
  };
}
