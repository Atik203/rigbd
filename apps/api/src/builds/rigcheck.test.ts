import { describe, expect, it } from "vitest";

import { buildPC } from "./builder";
import { validateBuild, type BuildParts, type PartProduct } from "./rigcheck";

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
