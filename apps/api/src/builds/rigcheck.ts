/**
 * RigCheck — deterministic compatibility validation (blueprint §4.3).
 * Pure functions over catalog products; no I/O. The LLM never participates.
 *
 * `checkBuildDetailed` is the single source of truth: it returns the C1–C12
 * checklist (pass / fail / pending / info) plus totals, missing parts and
 * wattage estimates. `validateBuild` is a thin compatibility wrapper so the
 * AI builder and swap flows keep their existing boolean/error contract.
 */

export interface PartProduct {
  id: string;
  name: string;
  slug?: string;
  brand?: string | null;
  price: number;
  stock: number;
  category: string; // category slug, e.g. "processor"
  specs: Record<string, unknown>;
  imageUrl?: string | null;
}

/**
 * Selected parts by category. `ram` and `storage` are the primary part of
 * their slot; additional RAM kits / storage drives live in `extraRam` /
 * `extraStorage` (manual builder only — AI builds keep one part per category).
 */
export interface BuildParts {
  [category: string]: PartProduct | PartProduct[] | undefined;
  processor?: PartProduct;
  motherboard?: PartProduct;
  ram?: PartProduct;
  storage?: PartProduct;
  "graphics-card"?: PartProduct;
  psu?: PartProduct;
  case?: PartProduct;
  cooler?: PartProduct;
  extraRam?: PartProduct[];
  extraStorage?: PartProduct[];
}

/** Categories where the manual builder accepts more than one part. */
export const MULTI_CATEGORIES = ["ram", "storage"] as const;
export const MAX_MULTI = 4;

export function isMultiCategory(category: string): category is (typeof MULTI_CATEGORIES)[number] {
  return category === "ram" || category === "storage";
}

/** Every selected RAM kit / storage drive, primary first. Other categories return their single part. */
export function listCategory(parts: BuildParts, category: string): PartProduct[] {
  if (category === "ram") return [...(parts.ram ? [parts.ram] : []), ...(parts.extraRam ?? [])];
  if (category === "storage") return [...(parts.storage ? [parts.storage] : []), ...(parts.extraStorage ?? [])];
  const single = parts[category];
  return single && !Array.isArray(single) ? [single] : [];
}

/** Copy of `parts` with a multi category replaced by the given ordered list. */
export function withCategoryList(parts: BuildParts, category: "ram" | "storage", list: PartProduct[]): BuildParts {
  const next: BuildParts = { ...parts };
  if (category === "ram") {
    delete next.ram;
    delete next.extraRam;
    if (list[0]) next.ram = list[0];
    if (list.length > 1) next.extraRam = list.slice(1);
  } else {
    delete next.storage;
    delete next.extraStorage;
    if (list[0]) next.storage = list[0];
    if (list.length > 1) next.extraStorage = list.slice(1);
  }
  return next;
}

/**
 * Copy of `parts` with the primary part of `category` replaced. Uses static
 * keys only (no dynamic property writes) so the category string can never be
 * used for prototype/property injection. For RAM/storage the extra kits/drives
 * are kept.
 */
export function withPrimaryPart(parts: BuildParts, category: string, candidate: PartProduct): BuildParts {
  switch (category) {
    case "processor":
      return { ...parts, processor: candidate };
    case "motherboard":
      return { ...parts, motherboard: candidate };
    case "ram":
      return withCategoryList(parts, "ram", [candidate, ...listCategory(parts, "ram").slice(1)]);
    case "storage":
      return withCategoryList(parts, "storage", [candidate, ...listCategory(parts, "storage").slice(1)]);
    case "graphics-card":
      return { ...parts, "graphics-card": candidate };
    case "psu":
      return { ...parts, psu: candidate };
    case "case":
      return { ...parts, case: candidate };
    case "cooler":
      return { ...parts, cooler: candidate };
    default:
      return parts;
  }
}

/** Flat list of every selected part, including additional RAM kits and storage drives. */
export function allSelectedParts(parts: BuildParts): PartProduct[] {
  const out: PartProduct[] = [];
  for (const key of Object.keys(parts)) {
    if (key === "extraRam" || key === "extraStorage") continue;
    const value = parts[key];
    if (value && !Array.isArray(value)) out.push(value);
  }
  out.push(...(parts.extraRam ?? []), ...(parts.extraStorage ?? []));
  return out;
}

export interface RigCheckOptions {
  requireGpu: boolean;
  budgetBdt?: number | null;
}

export type CheckStatus = "pass" | "fail" | "pending" | "info";

export interface RigCheckItem {
  id: string;
  rule: string;
  title: string;
  status: CheckStatus;
  message: string;
  categories: string[];
}

export interface RigCheckSummary {
  passed: number;
  failed: number;
  pending: number;
  info: number;
  total: number;
}

export interface RigCheckResult {
  ok: boolean;
  checks: RigCheckItem[];
  errors: string[];
  /** Required categories that still need a part (includes "cooler" when the CPU ships without one). */
  missing: string[];
  summary: RigCheckSummary;
  total: number;
  itemCount: number;
  estimatedWattage: number;
  gpuRecommendedPsuW: number | null;
  recommendedPsuW: number;
}

export const COMPONENT_CATEGORIES = [
  "processor",
  "motherboard",
  "ram",
  "graphics-card",
  "storage",
  "psu",
  "case",
  "cooler",
] as const;

/** Display order and labels for the manual builder slot rail. */
export const SLOT_ORDER = [
  "processor",
  "motherboard",
  "ram",
  "storage",
  "graphics-card",
  "psu",
  "case",
  "cooler",
] as const;

export const CATEGORY_LABELS: Record<string, string> = {
  processor: "Processor",
  motherboard: "Motherboard",
  ram: "Memory (RAM)",
  storage: "Storage",
  "graphics-card": "Graphics Card",
  psu: "Power Supply",
  case: "Case",
  cooler: "CPU Cooler",
};

const PHYSICAL_RULES = new Set([
  "socket",
  "ram_type",
  "case_form_factor",
  "gpu_clearance",
  "cooler_socket",
  "cooler_clearance",
  "psu_wattage",
  "psu_form_factor",
  "storage_interface",
]);

const BASE_REQUIRED = ["processor", "motherboard", "ram", "storage", "psu", "case"] as const;

const FORM_RANK: Record<string, number> = { ITX: 1, MATX: 2, ATX: 3, EATX: 4 };

function normSocket(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.toUpperCase().replace(/\s+/g, "");
  return s || null;
}

function normForm(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.toUpperCase().replace(/[\s-]/g, "");
  if (s.includes("EATX")) return "EATX";
  if (s.includes("MICROATX") || s === "MATX") return "MATX";
  if (s.includes("MINIITX") || s === "ITX") return "ITX";
  if (s.includes("ATX")) return "ATX";
  return null;
}

export function specNum(part: PartProduct | undefined, key: string): number | undefined {
  const v = part?.specs?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

export function specStr(part: PartProduct | undefined, key: string): string | undefined {
  const v = part?.specs?.[key];
  return typeof v === "string" && v ? v : undefined;
}

export function specList(part: PartProduct | undefined, key: string): unknown[] {
  const v = part?.specs?.[key];
  return Array.isArray(v) ? v : [];
}

export function totalOf(parts: BuildParts): number {
  return allSelectedParts(parts).reduce((sum, p) => sum + (p?.price ?? 0), 0);
}

/** External / portable USB drives live in the storage category but cannot be a PC's system drive. */
export function isInternalStorage(p: PartProduct | undefined): boolean {
  if (!p) return true;
  const text = `${p.name} ${specStr(p, "interface") ?? ""}`;
  return !/\b(external|portable|usb4?|type-c|type c|magsafe)\b/i.test(text);
}

/** Required component slots for a build (CPU cooler becomes required when the CPU has no bundled cooler). */
export function requiredCategories(parts: BuildParts, requireGpu: boolean): string[] {
  const required: string[] = [...BASE_REQUIRED, ...(requireGpu ? ["graphics-card"] : [])];
  const cpu = parts["processor"];
  const cooler = parts["cooler"];
  if (cpu && !cooler && cpu.specs?.["includes_cooler"] !== true) required.push("cooler");
  return required;
}

export function estimateWattage(parts: BuildParts): { estimatedWattage: number; gpuRecommendedPsuW: number | null; recommendedPsuW: number } {
  const cpu = parts["processor"];
  const gpu = parts["graphics-card"];
  const cpuTdp = specNum(cpu, "tdp_w") ?? 0;
  const gpuTdp = specNum(gpu, "tdp_w") ?? 0;
  const estimatedWattage = cpu || gpu ? Math.ceil((cpuTdp + gpuTdp) * 1.4) : 0;
  const gpuRecommendedPsuW = gpu ? (specNum(gpu, "recommended_psu_w") ?? null) : null;
  const recommendedPsuW = Math.max(estimatedWattage, gpuRecommendedPsuW ?? 0);
  return { estimatedWattage, gpuRecommendedPsuW, recommendedPsuW };
}

function joinNames(list: string[]): string {
  return list.join(", ");
}

/**
 * Structured RigCheck: C1–C12 checklist with pass / fail / pending / info.
 * - fail: a real incompatibility, missing spec or violation that blocks the build.
 * - pending: cannot be evaluated yet because a required part is not chosen.
 * - info: rule not applicable (optional part skipped, no budget set, bundled cooler).
 */
export function checkBuildDetailed(parts: BuildParts, opts: RigCheckOptions): RigCheckResult {
  const cpu = parts["processor"];
  const mobo = parts["motherboard"];
  const rams = listCategory(parts, "ram");
  const ram = rams[0];
  const gpu = parts["graphics-card"];
  const drives = listCategory(parts, "storage");
  const storage = drives[0];
  const psu = parts["psu"];
  const pcCase = parts["case"];
  const cooler = parts["cooler"];
  const requireGpu = opts.requireGpu;

  const checks: RigCheckItem[] = [];
  const push = (id: string, rule: string, title: string, status: CheckStatus, message: string, categories: string[]) => {
    checks.push({ id, rule, title, status, message, categories });
  };

  // ---- C1 CPU socket match -------------------------------------------------
  {
    const cpuSocket = normSocket(cpu?.specs?.["socket"]);
    const moboSocket = normSocket(mobo?.specs?.["socket"]);
    if (!cpu && !mobo) {
      push("C1", "socket", "CPU socket", "pending", "Choose a processor and a motherboard to verify the socket.", ["processor", "motherboard"]);
    } else if (cpu && !mobo) {
      push("C1", "socket", "CPU socket", "pending", `Choose a motherboard${cpuSocket ? ` with socket ${cpuSocket}` : ""} to verify the socket.`, ["processor", "motherboard"]);
    } else if (!cpu && mobo) {
      push("C1", "socket", "CPU socket", "pending", `Choose a processor${moboSocket ? ` for socket ${moboSocket}` : ""} to verify the socket.`, ["processor", "motherboard"]);
    } else if (!cpuSocket || !moboSocket) {
      const msg = !cpuSocket
        ? `missing spec: processor.socket (${cpu!.name}) — pick a processor with a listed socket.`
        : `missing spec: motherboard.socket (${mobo!.name}) — pick a motherboard with a listed socket.`;
      push("C1", "socket", "CPU socket", "fail", msg, ["processor", "motherboard"]);
    } else if (cpuSocket !== moboSocket) {
      push("C1", "socket", "CPU socket", "fail", `socket mismatch: CPU ${cpuSocket} vs motherboard ${moboSocket} — pick a matching board or CPU.`, ["processor", "motherboard"]);
    } else {
      push("C1", "socket", "CPU socket", "pass", `${cpuSocket} socket matches the ${cpu!.name} and ${mobo!.name}.`, ["processor", "motherboard"]);
    }
  }

  // ---- C2 RAM type (every installed kit must match) -----------------------
  {
    const kits = rams.map((p) => ({ p, type: specStr(p, "type")?.toUpperCase() }));
    const firstType = kits.find((k) => k.type)?.type;
    const rt = firstType;
    const mt = specStr(mobo, "ram_type")?.toUpperCase();
    if (!rams.length && !mobo) {
      push("C2", "ram_type", "Memory type", "pending", "Choose a motherboard and memory to verify the RAM type.", ["ram", "motherboard"]);
    } else if (mobo && !rams.length) {
      push("C2", "ram_type", "Memory type", "pending", `Choose memory${mt ? ` (${mt})` : ""} to verify the RAM type.`, ["ram", "motherboard"]);
    } else if (rams.length && !mobo) {
      push("C2", "ram_type", "Memory type", "pending", `Choose a motherboard${rt ? ` that supports ${rt}` : ""} to verify the RAM type.`, ["ram", "motherboard"]);
    } else if (!mt) {
      push("C2", "ram_type", "Memory type", "fail", `missing spec: motherboard.ram_type (${mobo!.name}) — pick a board with a listed memory type.`, ["ram", "motherboard"]);
    } else if (kits.some((k) => !k.type)) {
      const missing = kits.find((k) => !k.type)!.p;
      push("C2", "ram_type", "Memory type", "fail", `missing spec: ram.type (${missing.name}) — pick memory with a listed type.`, ["ram", "motherboard"]);
    } else {
      const bad = kits.filter((k) => k.type !== mt);
      if (bad.length) {
        const detail = bad.map((k) => `${k.p.name} (${k.type})`).join(", ");
        const msg =
          kits.length === 1
            ? `RAM type mismatch: ${detail} vs motherboard ${mt} — choose ${mt} memory or a ${bad[0].type} board.`
            : `${bad.length} of ${kits.length} memory kits do not match the motherboard (${mt}): ${detail} — use ${mt} kits only.`;
        push("C2", "ram_type", "Memory type", "fail", msg, ["ram", "motherboard"]);
      } else {
        const msg =
          kits.length === 1
            ? `${mt} memory matches the motherboard.`
            : `All ${kits.length} memory kits (${mt}) match the motherboard.`;
        push("C2", "ram_type", "Memory type", "pass", msg, ["ram", "motherboard"]);
      }
    }
  }

  // ---- C3 Case form factor -------------------------------------------------
  {
    if (!pcCase && !mobo) {
      push("C3", "case_form_factor", "Case form factor", "pending", "Choose a motherboard and a case to verify the form factor.", ["case", "motherboard"]);
    } else if (mobo && !pcCase) {
      const need = specStr(mobo, "form_factor");
      push("C3", "case_form_factor", "Case form factor", "pending", `Choose a case that fits ${need ?? "your"} motherboards.`, ["case", "motherboard"]);
    } else if (!mobo && pcCase) {
      push("C3", "case_form_factor", "Case form factor", "pending", "Choose a motherboard to verify the case form factor.", ["case", "motherboard"]);
    } else {
      const need = normForm(specStr(mobo, "form_factor"));
      const supported = specList(pcCase, "supported_form_factors").map(normForm).filter(Boolean) as string[];
      if (!need) {
        push("C3", "case_form_factor", "Case form factor", "fail", `missing spec: motherboard.form_factor (${mobo!.name}) — pick a board with a listed form factor.`, ["case", "motherboard"]);
      } else if (!supported.length) {
        push("C3", "case_form_factor", "Case form factor", "fail", `missing spec: case.supported_form_factors (${pcCase!.name}) — pick a case with listed supported boards.`, ["case", "motherboard"]);
      } else {
        const maxSupported = Math.max(...supported.map((f) => FORM_RANK[f] ?? 0));
        if ((FORM_RANK[need] ?? 0) > maxSupported) {
          push("C3", "case_form_factor", "Case form factor", "fail", `case ${pcCase!.name} does not support ${specStr(mobo, "form_factor")} form factor — pick a larger case or smaller board.`, ["case", "motherboard"]);
        } else {
          push("C3", "case_form_factor", "Case form factor", "pass", `Case fits ${specStr(mobo, "form_factor")} motherboards.`, ["case", "motherboard"]);
        }
      }
    }
  }

  // ---- C4 GPU clearance ----------------------------------------------------
  {
    if (!gpu) {
      if (requireGpu) {
        push("C4", "gpu_clearance", "GPU clearance", "pending", "Choose a graphics card to verify its length against the case.", ["graphics-card", "case"]);
      } else {
        push("C4", "gpu_clearance", "GPU clearance", "info", "No graphics card selected — clearance check not needed.", ["graphics-card", "case"]);
      }
    } else if (!pcCase) {
      push("C4", "gpu_clearance", "GPU clearance", "pending", `Choose a case with at least ${specNum(gpu, "length_mm") ?? "the card's"}mm GPU clearance.`, ["graphics-card", "case"]);
    } else {
      const len = specNum(gpu, "length_mm");
      const maxLen = specNum(pcCase, "max_gpu_length_mm");
      if (len === undefined) {
        push("C4", "gpu_clearance", "GPU clearance", "fail", `missing spec: graphics-card.length_mm (${gpu.name}) — pick a card with a listed length.`, ["graphics-card", "case"]);
      } else if (maxLen === undefined) {
        push("C4", "gpu_clearance", "GPU clearance", "fail", `missing spec: case.max_gpu_length_mm (${pcCase.name}) — pick a case with listed GPU clearance.`, ["graphics-card", "case"]);
      } else if (len > maxLen) {
        push("C4", "gpu_clearance", "GPU clearance", "fail", `GPU too long: ${len}mm > case max ${maxLen}mm — pick a shorter card or a roomier case.`, ["graphics-card", "case"]);
      } else {
        push("C4", "gpu_clearance", "GPU clearance", "pass", `GPU length ${len}mm fits the case (max ${maxLen}mm).`, ["graphics-card", "case"]);
      }
    }
  }

  // ---- C5 Cooler socket + requirement -------------------------------------
  const cpuIncludesCooler = cpu?.specs?.["includes_cooler"] === true;
  {
    const cpuSocket = normSocket(cpu?.specs?.["socket"]);
    if (!cpu) {
      push("C5", "cooler_socket", "Cooler socket", "pending", "Choose a processor first — cooler compatibility depends on its socket.", ["processor", "cooler"]);
    } else if (!cooler && cpuIncludesCooler) {
      push("C5", "cooler_socket", "Cooler socket", "info", `${cpu.name} includes a bundled cooler — no separate cooler needed.`, ["processor", "cooler"]);
    } else if (!cooler) {
      push("C5", "cooler_socket", "Cooler socket", "pending", "Choose a CPU cooler — this processor does not include one.", ["processor", "cooler"]);
    } else {
      const socks = specList(cooler, "supported_sockets").map((s) => normSocket(s));
      if (!socks.length) {
        push("C5", "cooler_socket", "Cooler socket", "fail", `missing spec: cooler.supported_sockets (${cooler.name}) — pick a cooler with listed sockets.`, ["processor", "cooler"]);
      } else if (!cpuSocket) {
        push("C5", "cooler_socket", "Cooler socket", "fail", `missing spec: processor.socket (${cpu.name}) — pick a processor with a listed socket.`, ["processor", "cooler"]);
      } else if (!socks.includes(cpuSocket)) {
        push("C5", "cooler_socket", "Cooler socket", "fail", `cooler does not support socket ${cpuSocket} — pick an ${cpuSocket}-compatible cooler.`, ["processor", "cooler"]);
      } else {
        push("C5", "cooler_socket", "Cooler socket", "pass", `${cooler.name} supports socket ${cpuSocket}.`, ["processor", "cooler"]);
      }
    }
  }

  // ---- C6 Cooler clearance / radiator -------------------------------------
  {
    if (!cooler) {
      if (cpuIncludesCooler) {
        push("C6", "cooler_clearance", "Cooler clearance", "info", "Using the bundled CPU cooler — no separate cooler clearance to check.", ["cooler", "case"]);
      } else {
        push("C6", "cooler_clearance", "Cooler clearance", "pending", "Choose a CPU cooler to verify it fits the case.", ["cooler", "case"]);
      }
    } else if (!pcCase) {
      const kind = specStr(cooler, "kind")?.toLowerCase();
      push(
        "C6",
        "cooler_clearance",
        "Cooler clearance",
        "pending",
        kind === "aio" ? `Choose a case that supports a ${specNum(cooler, "radiator_mm") ?? "matching"}mm radiator.` : `Choose a case with at least ${specNum(cooler, "height_mm") ?? "the cooler's"}mm cooler clearance.`,
        ["cooler", "case"],
      );
    } else {
      const kind = specStr(cooler, "kind")?.toLowerCase();
      if (kind === "aio") {
        const rad = specNum(cooler, "radiator_mm");
        const supported = specList(pcCase, "radiator_support").map(Number);
        if (rad === undefined) {
          push("C6", "cooler_clearance", "Cooler clearance", "fail", `missing spec: cooler.radiator_mm (${cooler.name}) — pick an AIO with a listed radiator size.`, ["cooler", "case"]);
        } else if (!supported.length) {
          push("C6", "cooler_clearance", "Cooler clearance", "info", `Case does not list radiator sizes — confirm ${rad}mm AIO support with the case specs.`, ["cooler", "case"]);
        } else if (!supported.includes(rad)) {
          push("C6", "cooler_clearance", "Cooler clearance", "fail", `case does not support ${rad}mm radiator — pick a smaller AIO or a case that lists ${rad}mm.`, ["cooler", "case"]);
        } else {
          push("C6", "cooler_clearance", "Cooler clearance", "pass", `Case supports the ${rad}mm AIO radiator.`, ["cooler", "case"]);
        }
      } else {
        const h = specNum(cooler, "height_mm");
        const maxH = specNum(pcCase, "max_cooler_height_mm");
        if (h === undefined) {
          push("C6", "cooler_clearance", "Cooler clearance", "fail", `missing spec: cooler.height_mm (${cooler.name}) — pick an air cooler with a listed height.`, ["cooler", "case"]);
        } else if (maxH === undefined) {
          push("C6", "cooler_clearance", "Cooler clearance", "fail", `missing spec: case.max_cooler_height_mm (${pcCase.name}) — pick a case with listed cooler clearance.`, ["cooler", "case"]);
        } else if (h > maxH) {
          push("C6", "cooler_clearance", "Cooler clearance", "fail", `cooler too tall: ${h}mm > case max ${maxH}mm — pick a shorter cooler or a roomier case.`, ["cooler", "case"]);
        } else {
          push("C6", "cooler_clearance", "Cooler clearance", "pass", `Cooler height ${h}mm fits under the case limit (${maxH}mm).`, ["cooler", "case"]);
        }
      }
    }
  }

  // ---- C7 PSU wattage + GPU recommendation --------------------------------
  const watts = estimateWattage(parts);
  {
    const needed = watts.estimatedWattage;
    const gpuRecommended = gpu ? (specNum(gpu, "recommended_psu_w") ?? undefined) : undefined;
    const recommended = watts.recommendedPsuW;
    if (!cpu) {
      push("C7", "psu_wattage", "Power supply wattage", "pending", "Choose a processor first to estimate power draw.", ["psu", "processor", "graphics-card"]);
    } else if (requireGpu && !gpu) {
      push("C7", "psu_wattage", "Power supply wattage", "pending", "Choose a graphics card to estimate power draw.", ["psu", "processor", "graphics-card"]);
    } else if (!psu) {
      push(
        "C7",
        "psu_wattage",
        "Power supply wattage",
        "pending",
        `Choose a power supply — estimated load ${needed}W${gpuRecommended ? `, GPU recommends ${gpuRecommended}W` : ""}.`,
        ["psu", "processor", "graphics-card"],
      );
    } else {
      const watt = specNum(psu, "wattage");
      if (watt === undefined) {
        push("C7", "psu_wattage", "Power supply wattage", "fail", `missing spec: psu.wattage (${psu.name}) — pick a PSU with a listed wattage.`, ["psu", "processor", "graphics-card"]);
      } else {
        const weak = watt < needed;
        const belowGpu = gpuRecommended !== undefined && watt < gpuRecommended;
        if (weak && belowGpu) {
          push("C7", "psu_wattage", "Power supply wattage", "fail", `PSU too weak: ${watt}W is below the ${needed}W estimated load and the GPU's ${gpuRecommended}W recommendation — pick at least ${recommended}W.`, ["psu", "processor", "graphics-card"]);
        } else if (weak) {
          push("C7", "psu_wattage", "Power supply wattage", "fail", `PSU too weak: ${watt}W < required ${needed}W (CPU+GPU load ×1.4) — pick at least ${recommended}W.`, ["psu", "processor", "graphics-card"]);
        } else if (belowGpu) {
          push("C7", "psu_wattage", "Power supply wattage", "fail", `PSU below GPU recommendation: ${watt}W < ${gpuRecommended}W — pick at least ${recommended}W.`, ["psu", "processor", "graphics-card"]);
        } else {
          push(
            "C7",
            "psu_wattage",
            "Power supply wattage",
            "pass",
            `${watt}W PSU covers the ${needed}W estimated load${gpuRecommended ? ` and the ${gpuRecommended}W GPU recommendation` : ""}.`,
            ["psu", "processor", "graphics-card"],
          );
        }
      }
    }
  }

  // ---- C8 PSU form factor --------------------------------------------------
  {
    const pf = specStr(psu, "form_factor")?.toUpperCase();
    const cf = specStr(pcCase, "psu_form_factor")?.toUpperCase() ?? "ATX";
    if (!psu && !pcCase) {
      push("C8", "psu_form_factor", "PSU form factor", "pending", "Choose a power supply and a case to verify PSU fit.", ["psu", "case"]);
    } else if (!psu) {
      push("C8", "psu_form_factor", "PSU form factor", "pending", `Choose a power supply (${cf} fits this case).`, ["psu", "case"]);
    } else if (!pcCase) {
      push("C8", "psu_form_factor", "PSU form factor", "pending", `Choose a case with an ${pf ?? "ATX"} PSU bay.`, ["psu", "case"]);
    } else if (!pf) {
      push("C8", "psu_form_factor", "PSU form factor", "fail", `missing spec: psu.form_factor (${psu.name}) — pick a PSU with a listed form factor.`, ["psu", "case"]);
    } else if (pf !== cf) {
      push("C8", "psu_form_factor", "PSU form factor", "fail", `PSU form factor mismatch: ${pf} vs case ${cf} — pick a ${cf} power supply or a case with a ${pf} bay.`, ["psu", "case"]);
    } else {
      push("C8", "psu_form_factor", "PSU form factor", "pass", `${pf} PSU matches the case's ${cf} bay.`, ["psu", "case"]);
    }
  }

  // ---- C9 Storage interface (every drive must fit the board's M.2 / SATA) --
  {
    const externalDrives = drives.filter((d) => !isInternalStorage(d));
    const kindOf = (d: PartProduct) => specStr(d, "kind")?.toLowerCase() ?? "";
    const nvme = drives.filter((d) => kindOf(d).includes("nvme"));
    const sata = drives.filter((d) => kindOf(d) && !kindOf(d).includes("nvme"));
    if (externalDrives.length) {
      push(
        "C9",
        "storage_interface",
        "Storage interface",
        "fail",
        `External or portable drives (${externalDrives.map((d) => d.name).join(", ")}) connect over USB and cannot be the system drive — choose an internal NVMe or SATA drive.`,
        ["storage", "motherboard"],
      );
    } else if (!drives.length && !mobo) {
      push("C9", "storage_interface", "Storage interface", "pending", "Choose a motherboard and storage to verify the drive interface.", ["storage", "motherboard"]);
    } else if (!drives.length) {
      push("C9", "storage_interface", "Storage interface", "pending", "Choose storage (NVMe uses M.2, SATA uses SATA ports).", ["storage", "motherboard"]);
    } else if (!mobo) {
      const kind = kindOf(storage!);
      push("C9", "storage_interface", "Storage interface", "pending", kind.includes("nvme") ? "Choose a motherboard with an M.2 slot for this NVMe drive." : "Choose a motherboard with a SATA port for this drive.", ["storage", "motherboard"]);
    } else {
      const missingKind = drives.find((d) => !kindOf(d));
      if (missingKind) {
        push("C9", "storage_interface", "Storage interface", "fail", `missing spec: storage.kind (${missingKind.name}) — pick a drive with a listed type.`, ["storage", "motherboard"]);
      } else {
        const fails: string[] = [];
        const slots = specNum(mobo, "m2_slots");
        const ports = specNum(mobo, "sata_ports");
        if (nvme.length) {
          if (slots === undefined) {
            fails.push(`missing spec: motherboard.m2_slots (${mobo.name}) — pick a board with listed M.2 slots.`);
          } else if (slots < nvme.length) {
            fails.push(
              nvme.length === 1 && slots === 0
                ? "motherboard has no M.2 slot for NVMe drive — pick a SATA SSD/HDD or a board with M.2."
                : `${nvme.length} NVMe drive${nvme.length === 1 ? " needs" : "s need"} ${nvme.length} M.2 slot${nvme.length === 1 ? "" : "s"} but ${mobo.name} has ${slots} — pick a board with more M.2 slots or use a SATA drive.`,
            );
          }
        }
        if (sata.length) {
          if (ports === undefined) {
            fails.push(`missing spec: motherboard.sata_ports (${mobo.name}) — pick a board with listed SATA ports.`);
          } else if (ports < sata.length) {
            fails.push(
              sata.length === 1 && ports === 0
                ? "motherboard has no SATA ports for this drive — pick an NVMe SSD or a board with SATA."
                : `${sata.length} SATA drive${sata.length === 1 ? " needs" : "s need"} ${sata.length} SATA port${sata.length === 1 ? "" : "s"} but ${mobo.name} has ${ports} — use NVMe or a board with more SATA ports.`,
            );
          }
        }
        if (fails.length) {
          push("C9", "storage_interface", "Storage interface", "fail", fails.join(" "), ["storage", "motherboard"]);
        } else if (drives.length === 1 && nvme.length === 1) {
          push("C9", "storage_interface", "Storage interface", "pass", `Motherboard has ${slots} M.2 slot${slots === 1 ? "" : "s"} for this NVMe SSD.`, ["storage", "motherboard"]);
        } else if (drives.length === 1) {
          push("C9", "storage_interface", "Storage interface", "pass", `Motherboard has ${ports} SATA port${ports === 1 ? "" : "s"} for this drive.`, ["storage", "motherboard"]);
        } else {
          const totals = [
            nvme.length ? `${nvme.length} NVMe (${slots} M.2 slot${slots === 1 ? "" : "s"})` : null,
            sata.length ? `${sata.length} SATA (${ports} port${ports === 1 ? "" : "s"})` : null,
          ]
            .filter(Boolean)
            .join(" and ");
          push("C9", "storage_interface", "Storage interface", "pass", `Motherboard has room for all ${drives.length} drives: ${totals}.`, ["storage", "motherboard"]);
        }
      }
    }
  }

  // ---- C10 Required parts --------------------------------------------------
  const required = requiredCategories(parts, requireGpu);
  const missing = required.filter((cat) => !parts[cat]);
  {
    if (missing.length === 0) {
      push("C10", "required_parts", "Required parts", "pass", `All ${required.length} required parts are selected.`, required);
    } else {
      const names = missing.map((c) => CATEGORY_LABELS[c] ?? c).join(", ");
      const extra = missing.includes("cooler") ? " (the selected CPU does not include a cooler)" : "";
      push("C10", "required_parts", "Required parts", "pending", `Still to choose (${missing.length}): ${names}${extra}.`, missing);
    }
  }

  // ---- C11 Stock -----------------------------------------------------------
  {
    const selected = allSelectedParts(parts);
    const out = selected.filter((p) => p.stock <= 0).map((p) => p.name);
    if (!selected.length) {
      push("C11", "stock", "Stock availability", "info", "No parts selected yet — stock is checked as you build.", []);
    } else if (out.length) {
      push("C11", "stock", "Stock availability", "fail", `out of stock: ${joinNames(out)} — remove it and pick an in-stock alternative.`, [...new Set(selected.map((p) => p.category))]);
    } else {
      push("C11", "stock", "Stock availability", "pass", `All ${selected.length} selected part${selected.length === 1 ? " is" : "s are"} in stock.`, [...new Set(selected.map((p) => p.category))]);
    }
  }

  // ---- C12 Budget ----------------------------------------------------------
  const total = totalOf(parts);
  const itemCount = allSelectedParts(parts).length;
  {
    const budget = opts.budgetBdt;
    if (budget == null) {
      push("C12", "budget", "Budget", "info", `No budget set — current total is ৳${total.toLocaleString("en-US")}.`, []);
    } else if (total > budget) {
      push("C12", "budget", "Budget", "fail", `over budget: total ৳${total.toLocaleString("en-US")} is ৳${(total - budget).toLocaleString("en-US")} over your ৳${budget.toLocaleString("en-US")} budget — swap a part or raise the budget.`, []);
    } else {
      push("C12", "budget", "Budget", "pass", `Total ৳${total.toLocaleString("en-US")} is within your ৳${budget.toLocaleString("en-US")} budget.`, []);
    }
  }

  const summary: RigCheckSummary = {
    passed: checks.filter((c) => c.status === "pass").length,
    failed: checks.filter((c) => c.status === "fail").length,
    pending: checks.filter((c) => c.status === "pending").length,
    info: checks.filter((c) => c.status === "info").length,
    total: checks.length,
  };
  const errors = checks.filter((c) => c.status === "fail").map((c) => c.message);
  return {
    ok: summary.failed === 0 && missing.length === 0,
    checks,
    errors,
    missing,
    summary,
    total,
    itemCount,
    estimatedWattage: watts.estimatedWattage,
    gpuRecommendedPsuW: watts.gpuRecommendedPsuW,
    recommendedPsuW: watts.recommendedPsuW,
  };
}

/** Backwards-compatible validation used by the AI builder, swaps and saves. */
export function validateBuild(parts: BuildParts, opts: RigCheckOptions): { ok: boolean; errors: string[] } {
  const detailed = checkBuildDetailed(parts, opts);
  const missingErrors = detailed.missing.map((cat) =>
    cat === "cooler" ? "missing required category: cooler (CPU does not include one)" : `missing required category: ${cat}`,
  );
  return { ok: detailed.ok, errors: [...detailed.errors, ...missingErrors] };
}

/**
 * Annotate a candidate part for the manual builder's chooser. Compares the
 * physical-compatibility checks (C1–C9) with and without the candidate so a
 * candidate is only blamed for conflicts it actually introduces.
 */
export function candidateCompatibility(
  parts: BuildParts,
  category: string,
  candidate: PartProduct,
  opts: { requireGpu?: boolean; mode?: "replace" | "add"; index?: number } = {},
): { compatible: boolean; reasons: string[] } {
  if (candidate.stock <= 0) return { compatible: false, reasons: ["Out of stock"] };
  const requireGpu = opts.requireGpu ?? false;
  const baseline = checkBuildDetailed(parts, { requireGpu, budgetBdt: null });
  const baselineFails = new Set(baseline.checks.filter((c) => c.status === "fail").map((c) => `${c.id}|${c.message}`));
  let trialParts: BuildParts;
  if (isMultiCategory(category)) {
    const current = listCategory(parts, category);
    if (opts.mode === "add") {
      if (current.length >= MAX_MULTI) {
        return { compatible: false, reasons: [`You can add up to ${MAX_MULTI} ${category === "ram" ? "memory kits" : "storage drives"}.`] };
      }
      trialParts = withCategoryList(parts, category, [...current, candidate]);
    } else {
      const index = Math.max(0, Math.min(opts.index ?? 0, Math.max(current.length - 1, 0)));
      const next = [...current];
      if (next.length) next[index] = candidate;
      else next.push(candidate);
      trialParts = withCategoryList(parts, category, next);
    }
  } else {
    trialParts = withPrimaryPart(parts, category, candidate);
  }
  const trial = checkBuildDetailed(trialParts, { requireGpu, budgetBdt: null });
  const reasons = trial.checks
    .filter((c) => c.status === "fail" && PHYSICAL_RULES.has(c.rule) && c.categories.includes(category) && !baselineFails.has(`${c.id}|${c.message}`))
    .map((c) => c.message);
  return { compatible: reasons.length === 0, reasons };
}

function formatCapacity(gb: number | undefined): string | null {
  if (gb === undefined) return null;
  return gb >= 1024 ? `${Number((gb / 1024).toFixed(gb % 1024 === 0 ? 0 : 1))}TB` : `${gb}GB`;
}

/** Short, factual spec summary for slot cards, chooser rows and saved build items. */
export function describePart(category: string, p: PartProduct): string {
  const socket = specStr(p, "socket");
  switch (category) {
    case "processor": {
      const cores = specNum(p, "cores");
      const threads = specNum(p, "threads");
      return (
        [cores !== undefined ? `${cores}C/${threads ?? cores}T` : null, socket, p.specs?.["includes_cooler"] === true ? "includes cooler" : null]
          .filter(Boolean)
          .join(" · ") || "Processor"
      );
    }
    case "motherboard":
      return (
        [socket, specStr(p, "ram_type"), specStr(p, "form_factor"), specNum(p, "m2_slots") !== undefined ? `${specNum(p, "m2_slots")}× M.2` : null, p.specs?.["wifi"] === true ? "Wi-Fi" : null]
          .filter(Boolean)
          .join(" · ") || "Motherboard"
      );
    case "ram":
      return (
        [
          specNum(p, "capacity_gb") !== undefined ? `${specNum(p, "capacity_gb")}GB` : null,
          specStr(p, "type"),
          specNum(p, "speed_mhz") !== undefined ? `${specNum(p, "speed_mhz")}MHz` : null,
          specNum(p, "modules") !== undefined ? `${specNum(p, "modules")}× module` : null,
        ]
          .filter(Boolean)
          .join(" · ") || "Memory"
      );
    case "graphics-card":
      return (
        [
          specStr(p, "chipset"),
          specNum(p, "vram_gb") !== undefined ? `${specNum(p, "vram_gb")}GB VRAM` : null,
          specNum(p, "length_mm") !== undefined ? `${specNum(p, "length_mm")}mm` : null,
          specNum(p, "recommended_psu_w") !== undefined ? `${specNum(p, "recommended_psu_w")}W PSU` : null,
        ]
          .filter(Boolean)
          .join(" · ") || "Graphics card"
      );
    case "storage": {
      const kind = specStr(p, "kind")?.toLowerCase();
      const label = kind === "nvme_ssd" ? "NVMe SSD" : kind === "sata_ssd" ? "SATA SSD" : kind === "hdd" ? "HDD" : (specStr(p, "interface") ?? null);
      return [formatCapacity(specNum(p, "capacity_gb")), label, specStr(p, "form_factor")].filter(Boolean).join(" · ") || "Storage";
    }
    case "psu":
      return (
        [
          specNum(p, "wattage") !== undefined ? `${specNum(p, "wattage")}W` : null,
          specStr(p, "efficiency"),
          p.specs?.["modular"] === true ? "modular" : null,
          specStr(p, "form_factor"),
        ]
          .filter(Boolean)
          .join(" · ") || "Power supply"
      );
    case "case": {
      const forms = specList(p, "supported_form_factors").map(String);
      return (
        [
          forms.length ? forms.join("/") : null,
          specNum(p, "max_gpu_length_mm") !== undefined ? `GPU ≤ ${specNum(p, "max_gpu_length_mm")}mm` : null,
          specNum(p, "max_cooler_height_mm") !== undefined ? `cooler ≤ ${specNum(p, "max_cooler_height_mm")}mm` : null,
          specStr(p, "color"),
        ]
          .filter(Boolean)
          .join(" · ") || "Case"
      );
    }
    case "cooler": {
      const kind = specStr(p, "kind")?.toLowerCase();
      const sockets = specList(p, "supported_sockets").length;
      const first = kind === "aio" ? `AIO ${specNum(p, "radiator_mm") !== undefined ? `${specNum(p, "radiator_mm")}mm` : "liquid cooling"}` : "Air cooler";
      return (
        [first, kind !== "aio" && specNum(p, "height_mm") !== undefined ? `${specNum(p, "height_mm")}mm` : null, sockets ? `${sockets} socket${sockets === 1 ? "" : "s"}` : null]
          .filter(Boolean)
          .join(" · ") || "CPU cooler"
      );
    }
    default:
      return "";
  }
}
