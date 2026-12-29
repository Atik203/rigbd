import { describe, expect, it } from "vitest";

import { buildPC } from "./builder";
import {
  candidateCompatibility,
  checkBuildDetailed,
  describePart,
  requiredCategories,
  validateBuild,
  type BuildParts,
  type PartProduct,
} from "./rigcheck";

function part(category: string, specs: Record<string, unknown>, price = 10000, name = category): PartProduct {
  return { id: `${category}-1`, name, price, stock: 5, category, specs };
}

function validParts(): BuildParts {
  return {
    processor: part("processor", { socket: "AM5", tdp_w: 105, cores: 8, includes_cooler: false }, 30000, "Ryzen 7 7700"),
    motherboard: part("motherboard", { socket: "AM5", ram_type: "DDR5", form_factor: "mATX", m2_slots: 2, sata_ports: 4, wifi: true }, 18000, "B650M"),
    ram: part("ram", { type: "DDR5", capacity_gb: 32, speed_mhz: 6000 }, 12000, "32GB DDR5"),
    "graphics-card": part("graphics-card", { chipset: "RTX 4060", vram_gb: 8, length_mm: 240, tdp_w: 115, recommended_psu_w: 550 }, 40000, "RTX 4060"),
    storage: part("storage", { kind: "nvme_ssd", capacity_gb: 1000, interface: "M.2 NVMe" }, 9000, "1TB NVMe"),
    psu: part("psu", { wattage: 650, efficiency: "80+ Bronze", modular: true, form_factor: "ATX" }, 8000, "650W Bronze"),
    case: part("case", { supported_form_factors: ["ATX", "mATX", "ITX"], max_gpu_length_mm: 400, max_cooler_height_mm: 165, psu_form_factor: "ATX" }, 6000, "Mid Tower"),
    cooler: part("cooler", { kind: "air", supported_sockets: ["AM5", "AM4"], height_mm: 150 }, 3000, "Air Cooler"),
  };
}

describe("RigCheck", () => {
  it("passes a fully compatible build", () => {
    const r = validateBuild(validParts(), { requireGpu: true, budgetBdt: 200000 });
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual([]);
  });

  it("rejects socket mismatch", () => {
    const parts = validParts();
    parts["motherboard"] = part("motherboard", { socket: "LGA1700", ram_type: "DDR5", form_factor: "mATX", m2_slots: 2, sata_ports: 4 }, 18000);
    const r = validateBuild(parts, { requireGpu: true });
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/socket mismatch/i);
  });

  it("rejects DDR mismatch", () => {
    const parts = validParts();
    parts["ram"] = part("ram", { type: "DDR4", capacity_gb: 16, speed_mhz: 3200 }, 5000);
    const r = validateBuild(parts, { requireGpu: true });
    expect(r.errors.join(" ")).toMatch(/RAM type mismatch/i);
  });

  it("rejects underpowered PSU", () => {
    const parts = validParts();
    parts["psu"] = part("psu", { wattage: 300, efficiency: "80+ Bronze", modular: false, form_factor: "ATX" }, 3000);
    const r = validateBuild(parts, { requireGpu: true });
    expect(r.errors.join(" ")).toMatch(/PSU too weak|below GPU recommendation/i);
  });

  it("rejects GPU longer than case clearance", () => {
    const parts = validParts();
    parts["case"] = part("case", { supported_form_factors: ["ATX", "mATX"], max_gpu_length_mm: 200, max_cooler_height_mm: 165, psu_form_factor: "ATX" }, 6000);
    const r = validateBuild(parts, { requireGpu: true });
    expect(r.errors.join(" ")).toMatch(/GPU too long/i);
  });

  it("rejects over-budget builds", () => {
    const r = validateBuild(validParts(), { requireGpu: true, budgetBdt: 50000 });
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/over budget/i);
  });
});

describe("buildPC", () => {
  it("finds a compatible within-budget build from a small catalog", () => {
    const catalog: PartProduct[] = [
      ...Object.values(validParts()).filter((p): p is PartProduct => Boolean(p)),
      part("processor", { socket: "AM4", tdp_w: 65, cores: 6, includes_cooler: true }, 15000, "Ryzen 5 5600"),
      part("motherboard", { socket: "AM4", ram_type: "DDR4", form_factor: "ATX", m2_slots: 1, sata_ports: 4 }, 9000, "B550"),
      part("ram", { type: "DDR4", capacity_gb: 16, speed_mhz: 3200 }, 4500, "16GB DDR4"),
    ];
    const result = buildPC(catalog, {
      budgetBdt: 160000, primaryUse: "gaming", target: "1080p", brands: [], avoidBrands: [],
      formFactor: null, color: null, notes: null, confidence: 0.9, missingFields: [],
    });
    expect(result.total).toBeLessThanOrEqual(160000);
    expect(result.items["processor"]).toBeDefined();
    expect(result.items["graphics-card"]).toBeDefined();
    expect(validateBuild(result.items, { requireGpu: true, budgetBdt: 160000 }).ok).toBe(true);
  });
});

function statusOf(parts: BuildParts, id: string, opts: { requireGpu?: boolean; budgetBdt?: number | null } = {}) {
  const r = checkBuildDetailed(parts, { requireGpu: opts.requireGpu ?? true, budgetBdt: opts.budgetBdt ?? null });
  return { r, check: r.checks.find((c) => c.id === id)! };
}

describe("checkBuildDetailed — structured C1–C12 checklist", () => {
  it("returns 12 checks, no failures and full pass on a compatible build", () => {
    const r = checkBuildDetailed(validParts(), { requireGpu: true, budgetBdt: 200000 });
    expect(r.ok).toBe(true);
    expect(r.checks).toHaveLength(12);
    expect(r.summary.failed).toBe(0);
    expect(r.summary.pending).toBe(0);
    expect(r.missing).toEqual([]);
    expect(r.errors).toEqual([]);
    expect(r.checks.every((c) => c.status === "pass")).toBe(true);
    expect(r.estimatedWattage).toBe(Math.ceil((105 + 115) * 1.4));
    expect(r.recommendedPsuW).toBe(550);
    expect(r.gpuRecommendedPsuW).toBe(550);
  });

  it("marks unevaluable rules as pending on partial builds and lists missing required parts", () => {
    const parts: BuildParts = {
      processor: part("processor", { socket: "AM5", tdp_w: 105, cores: 8, includes_cooler: false }, 30000, "Ryzen 7 7700"),
      motherboard: part("motherboard", { socket: "AM5", ram_type: "DDR5", form_factor: "mATX", m2_slots: 2, sata_ports: 4 }, 18000, "B650M"),
    };
    const { r, check } = statusOf(parts, "C10", { requireGpu: true });
    expect(r.ok).toBe(false);
    expect(r.summary.failed).toBe(0);
    expect(check.status).toBe("pending");
    expect(r.missing).toEqual(expect.arrayContaining(["ram", "storage", "psu", "case", "graphics-card", "cooler"]));
    expect(r.checks.find((c) => c.id === "C1")!.status).toBe("pass");
    expect(r.checks.find((c) => c.id === "C2")!.status).toBe("pending");
    expect(r.checks.find((c) => c.id === "C5")!.status).toBe("pending");
    expect(r.estimatedWattage).toBe(Math.ceil(105 * 1.4));
  });

  it("handles a CPU with a bundled cooler (no cooler slot needed)", () => {
    const parts = validParts();
    delete parts.cooler;
    parts.processor = part("processor", { socket: "AM5", tdp_w: 65, cores: 6, includes_cooler: true }, 18000, "Ryzen 5 8600G");
    const r = checkBuildDetailed(parts, { requireGpu: true, budgetBdt: null });
    expect(r.ok).toBe(true);
    expect(r.missing).not.toContain("cooler");
    expect(r.checks.find((c) => c.id === "C5")!.status).toBe("info");
    expect(r.checks.find((c) => c.id === "C6")!.status).toBe("info");
    expect(r.checks.find((c) => c.id === "C12")!.status).toBe("info");
    expect(requiredCategories(parts, true)).not.toContain("cooler");
    expect(requiredCategories({ processor: parts.processor }, true)).toEqual(
      expect.arrayContaining(["processor", "motherboard", "ram", "storage", "psu", "case", "graphics-card"]),
    );
  });

  it("requires a GPU for gaming builds but treats it as optional otherwise", () => {
    const parts = validParts();
    delete parts["graphics-card"];
    const gaming = checkBuildDetailed(parts, { requireGpu: true, budgetBdt: null });
    expect(gaming.ok).toBe(false);
    expect(gaming.missing).toContain("graphics-card");
    expect(gaming.checks.find((c) => c.id === "C4")!.status).toBe("pending");
    expect(gaming.checks.find((c) => c.id === "C7")!.status).toBe("pending");

    const office = checkBuildDetailed(parts, { requireGpu: false, budgetBdt: null });
    expect(office.ok).toBe(true);
    expect(office.missing).not.toContain("graphics-card");
    expect(office.checks.find((c) => c.id === "C4")!.status).toBe("info");
    expect(office.checks.find((c) => c.id === "C7")!.status).toBe("pass");
    expect(office.estimatedWattage).toBe(Math.ceil(105 * 1.4));
  });

  it("C3: rejects a case that does not support the motherboard form factor", () => {
    const parts = validParts();
    parts.case = part("case", { supported_form_factors: ["ITX"], max_gpu_length_mm: 400, max_cooler_height_mm: 165 }, 6000);
    const { r, check } = statusOf(parts, "C3");
    expect(check.status).toBe("fail");
    expect(check.message).toMatch(/does not support/i);
    expect(r.ok).toBe(false);
  });

  it("C5: rejects a cooler that does not support the CPU socket", () => {
    const parts = validParts();
    parts.cooler = part("cooler", { kind: "air", supported_sockets: ["AM4", "LGA1700"], height_mm: 150 }, 3000);
    const { r, check } = statusOf(parts, "C5");
    expect(check.status).toBe("fail");
    expect(check.message).toMatch(/cooler does not support socket AM5/i);
    expect(r.ok).toBe(false);
  });

  it("C6: rejects an air cooler that is taller than the case allows and an unsupported AIO radiator", () => {
    const tall = validParts();
    tall.cooler = part("cooler", { kind: "air", supported_sockets: ["AM5"], height_mm: 175 }, 3000);
    expect(statusOf(tall, "C6").check.message).toMatch(/cooler too tall/i);

    const aio = validParts();
    aio.case = part("case", { supported_form_factors: ["ATX", "mATX", "ITX"], max_gpu_length_mm: 400, max_cooler_height_mm: 165, radiator_support: [120, 240] }, 6000);
    aio.cooler = part("cooler", { kind: "aio", supported_sockets: ["AM5"], radiator_mm: 360 }, 9000);
    const { r, check } = statusOf(aio, "C6");
    expect(check.status).toBe("fail");
    expect(check.message).toMatch(/does not support 360mm radiator/i);
    expect(r.ok).toBe(false);
  });

  it("C7: reports both the estimated load and the GPU recommended PSU", () => {
    const parts = validParts();
    parts["graphics-card"] = part("graphics-card", { chipset: "RTX 4070", vram_gb: 12, length_mm: 250, tdp_w: 300, recommended_psu_w: 750 }, 70000);
    parts.psu = part("psu", { wattage: 750, efficiency: "80+ Gold", modular: true, form_factor: "ATX" }, 9000);
    const { r, check } = statusOf(parts, "C7");
    expect(r.estimatedWattage).toBe(Math.ceil((105 + 300) * 1.4)); // 567
    expect(r.recommendedPsuW).toBe(750);
    expect(check.status).toBe("pass");
    parts.psu = part("psu", { wattage: 500, efficiency: "80+ Bronze", modular: false, form_factor: "ATX" }, 5000);
    const weak = statusOf(parts, "C7").check;
    expect(weak.status).toBe("fail");
    expect(weak.message).toMatch(/PSU too weak: 500W is below the 567W estimated load/i);
    expect(weak.message).toMatch(/750W recommendation/i);
  });

  it("C8: rejects a PSU form factor mismatch", () => {
    const parts = validParts();
    parts.psu = part("psu", { wattage: 650, efficiency: "80+ Bronze", modular: true, form_factor: "SFX" }, 9000);
    const { r, check } = statusOf(parts, "C8");
    expect(check.status).toBe("fail");
    expect(check.message).toMatch(/PSU form factor mismatch: SFX vs case ATX/i);
    expect(r.ok).toBe(false);
  });

  it("C9: flags external/portable USB drives as unsuitable system storage", () => {
    const parts = validParts();
    parts.storage = part("storage", { kind: "sata_ssd", capacity_gb: 2048, interface: "SATA" }, 16000, "Corsair EX300U 2TB USB Type-C External SSD");
    const { r, check } = statusOf(parts, "C9");
    expect(check.status).toBe("fail");
    expect(check.message).toMatch(/external or portable drives/i);
    expect(r.ok).toBe(false);
    expect(validateBuild(parts, { requireGpu: true }).ok).toBe(false);
  });

  it("C9: rejects NVMe when the board has no M.2 slot and SATA when there are no SATA ports", () => {
    const noM2 = validParts();
    noM2.motherboard = part("motherboard", { socket: "AM5", ram_type: "DDR5", form_factor: "mATX", m2_slots: 0, sata_ports: 4 }, 18000);
    expect(statusOf(noM2, "C9").check.message).toMatch(/no M\.2 slot/i);

    const noSata = validParts();
    noSata.motherboard = part("motherboard", { socket: "AM5", ram_type: "DDR5", form_factor: "mATX", m2_slots: 2, sata_ports: 0 }, 18000);
    noSata.storage = part("storage", { kind: "sata_ssd", capacity_gb: 1000 }, 8000);
    expect(statusOf(noSata, "C9").check.message).toMatch(/no SATA ports/i);
  });

  it("C10: lists missing required parts with friendly names", () => {
    const parts = validParts();
    delete parts.ram;
    const { r, check } = statusOf(parts, "C10");
    expect(check.status).toBe("pending");
    expect(check.message).toMatch(/Still to choose \(1\): Memory \(RAM\)/);
    expect(r.missing).toEqual(["ram"]);
    expect(validateBuild(parts, { requireGpu: true }).errors.join(" ")).toMatch(/missing required category: ram/);
  });

  it("C11: flags out-of-stock parts", () => {
    const parts = validParts();
    parts.ram = part("ram", { type: "DDR5", capacity_gb: 32, speed_mhz: 6000 }, 12000, "32GB DDR5");
    parts.ram.stock = 0;
    const { r, check } = statusOf(parts, "C11");
    expect(check.status).toBe("fail");
    expect(check.message).toMatch(/out of stock: 32GB DDR5/i);
    expect(r.ok).toBe(false);
    expect(validateBuild(parts, { requireGpu: true }).ok).toBe(false);
  });

  it("C12: over-budget is a failure; missing budget is informational", () => {
    const parts = validParts();
    const noBudget = statusOf(parts, "C12", { budgetBdt: null });
    expect(noBudget.check.status).toBe("info");
    const over = statusOf(parts, "C12", { budgetBdt: 50000 });
    expect(over.check.status).toBe("fail");
    expect(over.check.message).toMatch(/over budget/i);
    expect(over.r.ok).toBe(false);
  });

  it("fails with a missing-spec message when a required spec is absent", () => {
    const parts = validParts();
    parts.processor = part("processor", { tdp_w: 105, cores: 8, includes_cooler: false }, 30000, "Mystery CPU");
    parts.motherboard = part("motherboard", { form_factor: "mATX", m2_slots: 2, sata_ports: 4 }, 18000, "Mystery Board");
    const { r, check } = statusOf(parts, "C1");
    expect(check.status).toBe("fail");
    expect(check.message).toMatch(/missing spec: processor\.socket/i);
    expect(r.checks.find((c) => c.id === "C2")!.message).toMatch(/missing spec: motherboard\.ram_type/i);
    expect(r.ok).toBe(false);
  });
});

describe("candidateCompatibility — chooser annotations", () => {
  const cpu = part("processor", { socket: "AM5", tdp_w: 105, cores: 8, includes_cooler: false }, 30000, "Ryzen 7 7700");
  const am5Board = part("motherboard", { socket: "AM5", ram_type: "DDR5", form_factor: "mATX", m2_slots: 2, sata_ports: 4 }, 18000, "B650M");
  const intelBoard = part("motherboard", { socket: "LGA1700", ram_type: "DDR5", form_factor: "mATX", m2_slots: 2, sata_ports: 4 }, 18000, "B760M");
  const ddr5 = part("ram", { type: "DDR5", capacity_gb: 16, speed_mhz: 6000 }, 6000, "16GB DDR5");
  const ddr4 = part("ram", { type: "DDR4", capacity_gb: 16, speed_mhz: 3200 }, 5000, "16GB DDR4");
  const midCase = part("case", { supported_form_factors: ["ATX", "mATX", "ITX"], max_gpu_length_mm: 300, max_cooler_height_mm: 160 }, 6000, "Mid Tower");
  const longGpu = part("graphics-card", { chipset: "RTX 5080", vram_gb: 16, length_mm: 340, tdp_w: 360, recommended_psu_w: 850 }, 180000, "RTX 5080");
  const psu850 = part("psu", { wattage: 850, efficiency: "80+ Gold", modular: true, form_factor: "ATX" }, 12000, "850W Gold");

  it("flags socket, RAM and clearance conflicts with clear reasons", () => {
    const intel = candidateCompatibility({ processor: cpu }, "motherboard", intelBoard, { requireGpu: true });
    expect(intel.compatible).toBe(false);
    expect(intel.reasons.join(" ")).toMatch(/socket mismatch: CPU AM5 vs motherboard LGA1700/i);
    expect(candidateCompatibility({ processor: cpu }, "motherboard", am5Board).compatible).toBe(true);

    const badRam = candidateCompatibility({ motherboard: am5Board }, "ram", ddr4);
    expect(badRam.compatible).toBe(false);
    expect(badRam.reasons.join(" ")).toMatch(/RAM type mismatch/i);
    expect(candidateCompatibility({ motherboard: am5Board }, "ram", ddr5).compatible).toBe(true);

    const tooLong = candidateCompatibility({ case: midCase }, "graphics-card", longGpu);
    expect(tooLong.compatible).toBe(false);
    expect(tooLong.reasons.join(" ")).toMatch(/GPU too long: 340mm > case max 300mm/i);
  });

  it("flags PSU conflicts caused by a new GPU or a weak PSU, and cooler/case conflicts", () => {
    const weakPsu = part("psu", { wattage: 550, efficiency: "80+ Bronze", modular: false, form_factor: "ATX" }, 6000, "550W Bronze");
    const gpuVsPsu = candidateCompatibility({ processor: cpu, psu: weakPsu }, "graphics-card", longGpu);
    expect(gpuVsPsu.compatible).toBe(false);
    expect(gpuVsPsu.reasons.join(" ")).toMatch(/PSU too weak|below GPU recommendation/i);
    expect(candidateCompatibility({ processor: cpu, psu: psu850 }, "graphics-card", longGpu).compatible).toBe(true);

    const smallCase = part("case", { supported_form_factors: ["ITX"], max_gpu_length_mm: 400, max_cooler_height_mm: 160 }, 6000, "ITX Case");
    const caseVsBoard = candidateCompatibility({ motherboard: am5Board }, "case", smallCase);
    expect(caseVsBoard.compatible).toBe(false);
    expect(caseVsBoard.reasons.join(" ")).toMatch(/does not support/i);

    const am4Cooler = part("cooler", { kind: "air", supported_sockets: ["AM4"], height_mm: 150 }, 3000, "AM4 Cooler");
    const coolerVsCpu = candidateCompatibility({ processor: cpu }, "cooler", am4Cooler);
    expect(coolerVsCpu.compatible).toBe(false);
    expect(coolerVsCpu.reasons.join(" ")).toMatch(/cooler does not support socket AM5/i);

    const tallCooler = part("cooler", { kind: "air", supported_sockets: ["AM5"], height_mm: 170 }, 3000, "Tall Cooler");
    const coolerVsCase = candidateCompatibility({ processor: cpu, case: midCase }, "cooler", tallCooler);
    expect(coolerVsCase.compatible).toBe(false);
    expect(coolerVsCase.reasons.join(" ")).toMatch(/cooler too tall/i);
  });

  it("does not blame a candidate for pre-existing failures in other slots", () => {
    // Existing CPU/motherboard socket mismatch must not mark a matching RAM stick incompatible.
    const res = candidateCompatibility({ processor: cpu, motherboard: intelBoard }, "ram", ddr5);
    expect(res.compatible).toBe(true);
    expect(res.reasons).toEqual([]);
  });

  it("rejects out-of-stock candidates and accepts any in-stock part on an empty build", () => {
    const empty = candidateCompatibility({}, "processor", cpu);
    expect(empty).toEqual({ compatible: true, reasons: [] });
    const ghost = { ...cpu, stock: 0, name: "Sold-out CPU" };
    expect(candidateCompatibility({}, "processor", ghost).compatible).toBe(false);
    expect(candidateCompatibility({}, "processor", ghost).reasons[0]).toMatch(/out of stock/i);
  });
});

describe("multiple RAM kits and storage drives", () => {
  it("C2 passes when every RAM kit matches and totals include the extras", () => {
    const parts = validParts();
    parts.extraRam = [part("ram", { type: "DDR5", capacity_gb: 16, speed_mhz: 6000 }, 7000, "16GB DDR5 kit")];
    const { r, check } = statusOf(parts, "C2");
    expect(check.status).toBe("pass");
    expect(check.message).toMatch(/All 2 memory kits \(DDR5\) match/i);
    expect(r.ok).toBe(true);
    expect(r.total).toBe(30000 + 18000 + 12000 + 7000 + 40000 + 9000 + 8000 + 6000 + 3000);
    expect(r.itemCount).toBe(9);
  });

  it("C2 fails when an additional RAM kit has the wrong type", () => {
    const parts = validParts();
    parts.extraRam = [part("ram", { type: "DDR4", capacity_gb: 16, speed_mhz: 3200 }, 5000, "16GB DDR4 kit")];
    const { r, check } = statusOf(parts, "C2");
    expect(check.status).toBe("fail");
    expect(check.message).toMatch(/1 of 2 memory kits do not match.*16GB DDR4 kit \(DDR4\)/i);
    expect(r.ok).toBe(false);
  });

  it("C9 counts NVMe and SATA drives against M.2 slots and SATA ports", () => {
    const parts = validParts();
    parts.extraStorage = [
      part("storage", { kind: "nvme_ssd", capacity_gb: 2000, interface: "M.2 NVMe" }, 15000, "2TB NVMe"),
      part("storage", { kind: "sata_ssd", capacity_gb: 1000 }, 8000, "1TB SATA SSD"),
    ];
    const okCheck = statusOf(parts, "C9").check;
    expect(okCheck.status).toBe("pass");
    expect(okCheck.message).toMatch(/all 3 drives: 2 NVMe \(2 M\.2 slots\) and 1 SATA \(4 ports\)/i);

    const oneSlot = validParts();
    oneSlot.motherboard = part("motherboard", { socket: "AM5", ram_type: "DDR5", form_factor: "mATX", m2_slots: 1, sata_ports: 4 }, 18000, "A620M");
    oneSlot.extraStorage = [part("storage", { kind: "nvme_ssd", capacity_gb: 2000 }, 15000, "2TB NVMe")];
    const failCheck = statusOf(oneSlot, "C9").check;
    expect(failCheck.status).toBe("fail");
    expect(failCheck.message).toMatch(/2 NVMe drives need 2 M\.2 slots but A620M has 1/i);
  });

  it("C9 rejects more SATA drives than ports", () => {
    const parts = validParts();
    parts.storage = part("storage", { kind: "sata_ssd", capacity_gb: 1000 }, 8000, "1TB SATA A");
    parts.motherboard = part("motherboard", { socket: "AM5", ram_type: "DDR5", form_factor: "mATX", m2_slots: 2, sata_ports: 1 }, 18000, "B650M");
    parts.extraStorage = [part("storage", { kind: "sata_hdd", capacity_gb: 2000 }, 9000, "2TB HDD")];
    const { check } = statusOf(parts, "C9");
    expect(check.status).toBe("fail");
    expect(check.message).toMatch(/2 SATA drives need 2 SATA ports but B650M has 1/i);
  });

  it("candidateCompatibility supports adding an extra RAM kit or storage drive", () => {
    const parts = validParts();
    const ddr5 = part("ram", { type: "DDR5", capacity_gb: 16, speed_mhz: 6000 }, 7000, "16GB DDR5");
    const ddr4 = part("ram", { type: "DDR4", capacity_gb: 16, speed_mhz: 3200 }, 5000, "16GB DDR4");
    expect(candidateCompatibility(parts, "ram", ddr5, { mode: "add" }).compatible).toBe(true);
    const bad = candidateCompatibility(parts, "ram", ddr4, { mode: "add" });
    expect(bad.compatible).toBe(false);
    expect(bad.reasons.join(" ")).toMatch(/1 of 2 memory kits do not match/i);

    const secondNvme = part("storage", { kind: "nvme_ssd", capacity_gb: 2000 }, 15000, "2TB NVMe");
    expect(candidateCompatibility(parts, "storage", secondNvme, { mode: "add" }).compatible).toBe(true);

    const full = validParts();
    full.extraStorage = [
      part("storage", { kind: "nvme_ssd", capacity_gb: 500, interface: "M.2 NVMe" }, 5000, "500GB NVMe"),
      part("storage", { kind: "nvme_ssd", capacity_gb: 500, interface: "M.2 NVMe" }, 5000, "500GB NVMe"),
      part("storage", { kind: "sata_ssd", capacity_gb: 500 }, 4000, "500GB SATA"),
    ];
    const capped = candidateCompatibility(full, "storage", secondNvme, { mode: "add" });
    expect(capped.compatible).toBe(false);
    expect(capped.reasons.join(" ")).toMatch(/up to 4 storage drives/i);
  });

  it("replacing an additional RAM kit keeps the other entries", () => {
    const parts = validParts();
    parts.extraRam = [part("ram", { type: "DDR5", capacity_gb: 16, speed_mhz: 6000 }, 7000, "16GB DDR5 kit")];
    const ddr4 = part("ram", { type: "DDR4", capacity_gb: 16, speed_mhz: 3200 }, 5000, "DDR4 kit");
    expect(candidateCompatibility(parts, "ram", ddr4, { mode: "replace", index: 1 }).compatible).toBe(false);
    const ddr5 = part("ram", { type: "DDR5", capacity_gb: 32, speed_mhz: 6000 }, 14000, "32GB DDR5 kit");
    expect(candidateCompatibility(parts, "ram", ddr5, { mode: "replace", index: 1 }).compatible).toBe(true);
  });
});

describe("describePart", () => {
  it("produces short factual summaries for every component slot", () => {
    const parts = validParts();
    expect(describePart("processor", parts.processor!)).toMatch(/8C\/8T · AM5/);
    expect(describePart("motherboard", parts.motherboard!)).toMatch(/AM5 · DDR5 · mATX/);
    expect(describePart("ram", parts.ram!)).toMatch(/32GB · DDR5 · 6000MHz/);
    expect(describePart("graphics-card", parts["graphics-card"]!)).toMatch(/RTX 4060 · 8GB VRAM · 240mm · 550W PSU/);
    expect(describePart("storage", parts.storage!)).toMatch(/1000GB · NVMe SSD/);
    expect(describePart("psu", parts.psu!)).toMatch(/650W · 80\+ Bronze/);
    expect(describePart("case", parts.case!)).toMatch(/ATX\/mATX\/ITX · GPU ≤ 400mm/);
    expect(describePart("cooler", parts.cooler!)).toMatch(/Air cooler · 150mm/);
  });
});
