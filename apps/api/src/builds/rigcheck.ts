/**
 * RigCheck — deterministic compatibility validation (blueprint §4.3).
 * Pure functions over catalog products; no I/O. The LLM never participates.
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

export type BuildParts = Partial<Record<string, PartProduct>>;

export interface RigCheckOptions {
  requireGpu: boolean;
  budgetBdt?: number | null;
}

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
  return Object.values(parts).reduce((sum, p) => sum + (p?.price ?? 0), 0);
}

export function validateBuild(parts: BuildParts, opts: RigCheckOptions): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const required = [...BASE_REQUIRED, ...(opts.requireGpu ? ["graphics-card"] : [])];
  for (const cat of required) {
    if (!parts[cat]) errors.push(`missing required category: ${cat}`);
  }
  const cpu = parts["processor"];
  const mobo = parts["motherboard"];
  const ram = parts["ram"];
  const gpu = parts["graphics-card"];
  const storage = parts["storage"];
  const psu = parts["psu"];
  const pcCase = parts["case"];
  const cooler = parts["cooler"];

  for (const [cat, part] of Object.entries(parts)) {
    if (part && part.stock <= 0) errors.push(`out of stock: ${part.name}`);
  }

  // C1 socket match
  const cpuSocket = normSocket(cpu?.specs?.["socket"]);
  const moboSocket = normSocket(mobo?.specs?.["socket"]);
  if (cpu && mobo) {
    if (!cpuSocket) errors.push(`missing spec: processor.socket (${cpu.name})`);
    if (!moboSocket) errors.push(`missing spec: motherboard.socket (${mobo.name})`);
    if (cpuSocket && moboSocket && cpuSocket !== moboSocket) {
      errors.push(`socket mismatch: CPU ${cpuSocket} vs motherboard ${moboSocket}`);
    }
  }
  // C2 RAM type
  if (ram && mobo) {
    const rt = specStr(ram, "type")?.toUpperCase();
    const mt = specStr(mobo, "ram_type")?.toUpperCase();
    if (!rt) errors.push(`missing spec: ram.type (${ram.name})`);
    if (!mt) errors.push(`missing spec: motherboard.ram_type (${mobo.name})`);
    if (rt && mt && rt !== mt) errors.push(`RAM type mismatch: ${rt} vs motherboard ${mt}`);
  }
  // C3 case form factor (larger case supports smaller boards)
  if (pcCase && mobo) {
    const need = normForm(specStr(mobo, "form_factor"));
    const supported = specList(pcCase, "supported_form_factors").map(normForm).filter(Boolean) as string[];
    if (!need) errors.push(`missing spec: motherboard.form_factor (${mobo.name})`);
    if (!supported.length) errors.push(`missing spec: case.supported_form_factors (${pcCase.name})`);
    if (need && supported.length) {
      const maxSupported = Math.max(...supported.map((f) => FORM_RANK[f] ?? 0));
      if ((FORM_RANK[need] ?? 0) > maxSupported) {
        errors.push(`case ${pcCase.name} does not support ${specStr(mobo, "form_factor")} form factor`);
      }
    }
  }
  // C4 GPU length
  if (gpu && pcCase) {
    const len = specNum(gpu, "length_mm");
    const maxLen = specNum(pcCase, "max_gpu_length_mm");
    if (len === undefined) errors.push(`missing spec: graphics-card.length_mm (${gpu.name})`);
    if (maxLen === undefined) errors.push(`missing spec: case.max_gpu_length_mm (${pcCase.name})`);
    if (len !== undefined && maxLen !== undefined && len > maxLen) {
      errors.push(`GPU too long: ${len}mm > case max ${maxLen}mm`);
    }
  }
  // C5/C6 cooler
  const cpuIncludesCooler = cpu?.specs?.["includes_cooler"] === true;
  if (!cooler && cpu && !cpuIncludesCooler) {
    errors.push("missing required category: cooler (CPU does not include one)");
  }
  if (cooler && cpuSocket) {
    const socks = specList(cooler, "supported_sockets").map((s) => normSocket(s));
    if (!socks.length) errors.push(`missing spec: cooler.supported_sockets (${cooler.name})`);
    else if (!socks.includes(cpuSocket)) errors.push(`cooler does not support socket ${cpuSocket}`);
  }
  if (cooler && pcCase) {
    const kind = specStr(cooler, "kind")?.toLowerCase();
    if (kind === "aio") {
      const rad = specNum(cooler, "radiator_mm");
      const supported = specList(pcCase, "radiator_support").map(Number);
      if (rad === undefined) errors.push(`missing spec: cooler.radiator_mm (${cooler.name})`);
      else if (supported.length && !supported.includes(rad)) {
        errors.push(`case does not support ${rad}mm radiator`);
      }
    } else {
      const h = specNum(cooler, "height_mm");
      const maxH = specNum(pcCase, "max_cooler_height_mm");
      if (h === undefined) errors.push(`missing spec: cooler.height_mm (${cooler.name})`);
      if (maxH === undefined) errors.push(`missing spec: case.max_cooler_height_mm (${pcCase.name})`);
      if (h !== undefined && maxH !== undefined && h > maxH) {
        errors.push(`cooler too tall: ${h}mm > case max ${maxH}mm`);
      }
    }
  }
  // C7 PSU wattage + recommended
  if (psu && cpu) {
    const watt = specNum(psu, "wattage");
    if (watt === undefined) errors.push(`missing spec: psu.wattage (${psu.name})`);
    const cpuTdp = specNum(cpu, "tdp_w") ?? 0;
    const gpuTdp = gpu ? (specNum(gpu, "tdp_w") ?? 0) : 0;
    const needed = Math.ceil((cpuTdp + gpuTdp) * 1.4);
    const gpuRecommended = gpu ? specNum(gpu, "recommended_psu_w") : undefined;
    if (watt !== undefined) {
      if (watt < needed) errors.push(`PSU too weak: ${watt}W < required ${needed}W (CPU+GPU load ×1.4)`);
      if (gpuRecommended !== undefined && watt < gpuRecommended) {
        errors.push(`PSU below GPU recommendation: ${watt}W < ${gpuRecommended}W`);
      }
    }
  }
  // C8 PSU form factor. Seed case specs often omit psu_form_factor;
  // ATX is the near-universal standard and the documented assumption here.
  if (psu && pcCase) {
    const pf = specStr(psu, "form_factor")?.toUpperCase();
    const cf = specStr(pcCase, "psu_form_factor")?.toUpperCase() ?? "ATX";
    if (!pf) errors.push(`missing spec: psu.form_factor (${psu.name})`);
    if (pf && pf !== cf) errors.push(`PSU form factor mismatch: ${pf} vs case ${cf}`);
  }
  // C9 storage interface
  if (storage && mobo) {
    const kind = specStr(storage, "kind")?.toLowerCase();
    if (!kind) errors.push(`missing spec: storage.kind (${storage.name})`);
    else if (kind.includes("nvme")) {
      const slots = specNum(mobo, "m2_slots");
      if (slots === undefined) errors.push(`missing spec: motherboard.m2_slots (${mobo.name})`);
      else if (slots < 1) errors.push("motherboard has no M.2 slot for NVMe drive");
    } else {
      const ports = specNum(mobo, "sata_ports");
      if (ports === undefined) errors.push(`missing spec: motherboard.sata_ports (${mobo.name})`);
      else if (ports < 1) errors.push("motherboard has no SATA ports for this drive");
    }
  }
  // C12 budget
  if (opts.budgetBdt != null) {
    const total = totalOf(parts);
    if (total > opts.budgetBdt) errors.push(`over budget: ৳${total} > ৳${opts.budgetBdt}`);
  }
  return { ok: errors.length === 0, errors };
}
