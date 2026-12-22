import { describe, expect, it } from "vitest";

import {
  computeCatalogFacets,
  matchesSpecFilters,
  parseSpecFilters,
  type CatalogFacetFilters,
  type CatalogFacetGroup,
  type CatalogFacets,
  type FacetRow,
} from "./catalog-facets";

const NOW = new Date("2026-06-01T12:00:00.000Z");

function row(overrides: Partial<FacetRow> = {}): FacetRow {
  return {
    brand: "Corsair",
    price: 10000,
    compareAtPrice: null,
    dealEndsAt: null,
    stock: 5,
    ratingAvg: 4.2,
    specs: {},
    ...overrides,
  };
}

function emptyFilters(overrides: Partial<CatalogFacetFilters> = {}): CatalogFacetFilters {
  return {
    brands: [],
    minPrice: null,
    maxPrice: null,
    minRating: null,
    inStock: false,
    onOffer: false,
    spec: {},
    ...overrides,
  };
}

function facetsFor(
  categorySlug: string,
  rows: FacetRow[],
  filters: Partial<CatalogFacetFilters> = {},
  now: Date = NOW,
): CatalogFacets {
  return computeCatalogFacets({
    rows,
    category: { slug: categorySlug, name: categorySlug },
    filters: emptyFilters(filters),
    now,
  });
}

function group(result: CatalogFacets, key: string): CatalogFacetGroup {
  const found = result.specs.find((g) => g.key === key);
  if (!found) throw new Error(`missing spec group ${key}`);
  return found;
}

function optionMap(g: CatalogFacetGroup): Record<string, { value: string; label: string; count: number; selected: boolean }> {
  return Object.fromEntries(g.options.map((o) => [o.value, o]));
}

describe("catalog facets", () => {
  it("builds RAM spec groups in config order with labels and counts", () => {
    const rows = [
      row({ specs: { type: "DDR5", capacity_gb: 16, speed_mhz: 6000, modules: 2 } }),
      row({ specs: { type: "DDR5", capacity_gb: 32, speed_mhz: 5600, modules: 1 } }),
      row({ specs: { type: "DDR4", capacity_gb: 8, speed_mhz: 3200, modules: 2 } }),
      row({ specs: { type: "DDR3", capacity_gb: 4, speed_mhz: 1600, modules: 4 } }),
    ];
    const result = facetsFor("ram", rows);

    expect(result.total).toBe(4);
    expect(result.category).toEqual({ slug: "ram", name: "ram" });
    expect(result.specs.map((g) => g.key)).toEqual(["type", "capacity_gb", "speed_mhz", "modules"]);
    expect(result.specs.map((g) => g.label)).toEqual(["Memory type", "Capacity", "Speed", "Modules"]);

    // Selected first, then count desc, then label asc (case-insensitive).
    expect(group(result, "type").options).toEqual([
      { value: "DDR5", label: "DDR5", count: 2, selected: false },
      { value: "DDR3", label: "DDR3", count: 1, selected: false },
      { value: "DDR4", label: "DDR4", count: 1, selected: false },
    ]);

    const capacity = group(result, "capacity_gb");
    expect(capacity.kind).toBe("buckets");
    expect(capacity.options.map((o) => [o.value, o.label, o.count])).toEqual([
      ["le8", "8GB or less", 2],
      ["9-16", "9–16GB", 1],
      ["17-32", "17–32GB", 1],
      ["ge33", "33GB+", 0],
    ]);

    const speed = group(result, "speed_mhz");
    expect(speed.options.map((o) => [o.value, o.label, o.count])).toEqual([
      ["le3200", "Up to 3200MHz", 2],
      ["3201-5600", "3201–5600MHz", 1],
      ["5601-6000", "5601–6000MHz", 1],
      ["ge6001", "6001MHz+", 0],
    ]);

    const modules = optionMap(group(result, "modules"));
    expect(modules["2"]).toEqual({ value: "2", label: "Dual module", count: 2, selected: false });
    expect(modules["1"]).toEqual({ value: "1", label: "Single module", count: 1, selected: false });
    expect(modules["4"]).toEqual({ value: "4", label: "4 modules", count: 1, selected: false });
  });

  it("uses configured value labels for storage, cooler and monitor terms", () => {
    const storage = facetsFor("storage", [
      row({ specs: { kind: "nvme_ssd", capacity_gb: 1000 } }),
      row({ specs: { kind: "sata_ssd", capacity_gb: 512 } }),
      row({ specs: { kind: "hdd", capacity_gb: 2048 } }),
    ]);
    expect(group(storage, "kind").label).toBe("Drive type");
    expect(group(storage, "kind").options.map((o) => [o.value, o.label, o.count])).toEqual([
      ["hdd", "HDD", 1],
      ["nvme_ssd", "NVMe SSD", 1],
      ["sata_ssd", "SATA SSD", 1],
    ]);
    expect(group(storage, "capacity_gb").options.map((o) => [o.value, o.label, o.count])).toEqual([
      ["le512", "512GB or less", 1],
      ["513-1024", "513GB–1TB", 1],
      ["1025-2048", "1–2TB", 1],
      ["2049-4096", "2–4TB", 0],
      ["ge4097", "4TB+", 0],
    ]);

    const cooler = facetsFor("cooler", [
      row({ specs: { kind: "air", supported_sockets: ["AM5", "AM4"], height_mm: 155 } }),
      row({ specs: { kind: "aio", supported_sockets: ["AM5", "LGA1700"], height_mm: 75 } }),
    ]);
    expect(group(cooler, "kind").label).toBe("Cooler type");
    expect(group(cooler, "kind").options.map((o) => [o.value, o.label])).toEqual([
      ["air", "Air cooler"],
      ["aio", "Liquid AIO"],
    ]);
    expect(group(cooler, "supported_sockets").options.map((o) => [o.value, o.count])).toEqual([
      ["AM5", 2],
      ["AM4", 1],
      ["LGA1700", 1],
    ]);
    expect(group(cooler, "height_mm").options.map((o) => [o.value, o.label, o.count])).toEqual([
      ["le120", "Up to 120mm", 1],
      ["121-150", "121–150mm", 0],
      ["151-170", "151–170mm", 1],
      ["ge171", "171mm+", 0],
    ]);

    const monitor = facetsFor("monitor", [
      row({ specs: { size_inch: 27, resolution: "2560x1440", refresh_hz: 165 } }),
      row({ specs: { size_inch: 24, resolution: "1920x1080", refresh_hz: 60 } }),
    ]);
    expect(monitor.specs.map((g) => g.key)).toEqual(["size_inch", "resolution", "refresh_hz"]);
    expect(group(monitor, "size_inch").options.map((o) => [o.value, o.label, o.count])).toEqual([
      ["le24", 'Up to 24"', 1],
      ["24.1-27", '24.1–27"', 1],
      ["27.1-32", '27.1–32"', 0],
      ["ge32.1", '32.1"+', 0],
    ]);
    expect(group(monitor, "resolution").options.map((o) => [o.value, o.label])).toEqual([
      ["1920x1080", "1080p (1920×1080)"],
      ["2560x1440", "1440p (2560×1440)"],
    ]);
    expect(group(monitor, "refresh_hz").options.map((o) => [o.value, o.label, o.count])).toEqual([
      ["le60", "60Hz or less", 1],
      ["61-100", "61–100Hz", 0],
      ["101-144", "101–144Hz", 0],
      ["145-165", "145–165Hz", 1],
      ["ge166", "166Hz+", 0],
    ]);
  });

  it("treats bucket bounds as inclusive and ignores missing or non-numeric specs", () => {
    const capacityRows = [8, 9, 16, 17, 32, 33].map((capacity_gb) => row({ specs: { capacity_gb } }));
    capacityRows.push(row({ specs: { capacity_gb: "not-a-number" } }));
    capacityRows.push(row({ specs: {} }));
    expect(group(facetsFor("ram", capacityRows), "capacity_gb").options.map((o) => [o.value, o.count])).toEqual([
      ["le8", 1],
      ["9-16", 2],
      ["17-32", 2],
      ["ge33", 1],
    ]);

    const speedRows = [3200, 3201, 5600, 5601, 6000, 6001].map((speed_mhz) => row({ specs: { speed_mhz } }));
    expect(group(facetsFor("ram", speedRows), "speed_mhz").options.map((o) => [o.value, o.count])).toEqual([
      ["le3200", 1],
      ["3201-5600", 2],
      ["5601-6000", 2],
      ["ge6001", 1],
    ]);

    const gpuRows = [200, 201, 250, 251, 300, 301].map((length_mm) =>
      row({ specs: { chipset: "RTX 5060", length_mm, recommended_psu_w: 550 } }),
    );
    const gpu = facetsFor("graphics-card", gpuRows);
    expect(group(gpu, "length_mm").options.map((o) => [o.value, o.count])).toEqual([
      ["le200", 1],
      ["201-250", 2],
      ["251-300", 2],
      ["ge301", 1],
    ]);
    expect(group(gpu, "recommended_psu_w").options.map((o) => [o.value, o.count])).toEqual([
      ["le550", 6],
      ["551-750", 0],
      ["ge751", 0],
    ]);
  });

  it("computes disjunctive counts per group and total across all filters", () => {
    const rows = [
      row({ brand: "Corsair", price: 10000, ratingAvg: 4.6, stock: 5, specs: { type: "DDR5", capacity_gb: 16, speed_mhz: 6000 } }),
      row({ brand: "G.Skill", price: 20000, ratingAvg: 4.2, stock: 0, specs: { type: "DDR5", capacity_gb: 32, speed_mhz: 6000 } }),
      row({ brand: "Corsair", price: 8000, ratingAvg: 3.8, stock: 3, specs: { type: "DDR4", capacity_gb: 16, speed_mhz: 3200 } }),
    ];

    // Selecting a spec value keeps its own group's counts and shrinks other groups.
    const byType = facetsFor("ram", rows, { spec: { type: ["DDR5"] } });
    expect(byType.total).toBe(2);
    expect(byType.brands.map((b) => [b.value, b.count, b.selected])).toEqual([
      ["Corsair", 1, false],
      ["G.Skill", 1, false],
    ]);
    expect(group(byType, "type").options.map((o) => [o.value, o.count, o.selected])).toEqual([
      ["DDR5", 2, true],
      ["DDR4", 1, false],
    ]);
    expect(group(byType, "capacity_gb").options.map((o) => [o.value, o.count])).toEqual([
      ["le8", 0],
      ["9-16", 1],
      ["17-32", 1],
      ["ge33", 0],
    ]);
    expect(group(byType, "speed_mhz").options.map((o) => [o.value, o.count])).toEqual([
      ["le3200", 0],
      ["3201-5600", 0],
      ["5601-6000", 2],
      ["ge6001", 0],
    ]);

    // Selecting a brand shrinks spec counts but leaves brand counts intact.
    const byBrand = facetsFor("ram", rows, { brands: ["Corsair"] });
    expect(byBrand.total).toBe(2);
    expect(byBrand.brands.map((b) => [b.value, b.count, b.selected])).toEqual([
      ["Corsair", 2, true],
      ["G.Skill", 1, false],
    ]);
    expect(group(byBrand, "type").options.map((o) => [o.value, o.count])).toEqual([
      ["DDR4", 1],
      ["DDR5", 1],
    ]);
    expect(group(byBrand, "capacity_gb").options.map((o) => [o.value, o.count])).toEqual([
      ["le8", 0],
      ["9-16", 2],
      ["17-32", 0],
      ["ge33", 0],
    ]);

    // Combined filters: total reflects both, each group ignores only its own selection.
    const combined = facetsFor("ram", rows, { brands: ["Corsair"], spec: { type: ["DDR5"] } });
    expect(combined.total).toBe(1);
    expect(combined.brands.map((b) => [b.value, b.count, b.selected])).toEqual([
      ["Corsair", 1, true],
      ["G.Skill", 1, false],
    ]);
    expect(group(combined, "type").options.map((o) => [o.value, o.count, o.selected])).toEqual([
      ["DDR5", 1, true],
      ["DDR4", 1, false],
    ]);
    expect(group(combined, "capacity_gb").options.map((o) => [o.value, o.count])).toEqual([
      ["le8", 0],
      ["9-16", 1],
      ["17-32", 0],
      ["ge33", 0],
    ]);
    // Non-spec groups also ignore only their own selection.
    expect(combined.price.buckets.find((b) => b.value === "5k-15k")?.count).toBe(1);
    expect(combined.ratings.map((r) => r.count)).toEqual([1, 1, 1]);
    expect(combined.availability.inStock.count).toBe(1);
  });

  it("matches array term specs case-insensitively with OR within a group and AND across groups", () => {
    const rows = [
      row({ brand: "Lian Li", specs: { supported_form_factors: ["ATX", "mATX", "ITX"], color: "Black", max_gpu_length_mm: 400 } }),
      row({ brand: "NZXT", specs: { supported_form_factors: ["atx", "Micro-ATX"], color: "White", max_gpu_length_mm: 320 } }),
      row({ brand: "Cooler Master", specs: { supported_form_factors: ["ITX"], color: "Black", max_gpu_length_mm: 280 } }),
    ];

    const result = facetsFor("case", rows, { spec: { supported_form_factors: ["atx"] } });
    expect(result.total).toBe(2);
    const boards = optionMap(group(result, "supported_form_factors"));
    expect(boards["ATX"]).toMatchObject({ label: "ATX", count: 2, selected: true });
    expect(boards["mATX"]).toMatchObject({ label: "mATX", count: 1, selected: false });
    expect(boards["ITX"]).toMatchObject({ label: "ITX", count: 2, selected: false });
    expect(boards["Micro-ATX"]).toMatchObject({ label: "Micro-ATX", count: 1, selected: false });
    // Colour applies the board selection.
    expect(optionMap(group(result, "color"))).toMatchObject({
      Black: { count: 1 },
      White: { count: 1 },
    });

    expect(matchesSpecFilters({ supported_form_factors: ["ATX", "mATX"] }, "case", { supported_form_factors: ["atx"] })).toBe(true);
    expect(matchesSpecFilters({ supported_form_factors: ["ITX"] }, "case", { supported_form_factors: ["atx", "itx"] })).toBe(true);
    expect(matchesSpecFilters({ supported_form_factors: ["ITX"] }, "case", { supported_form_factors: ["atx"] })).toBe(false);
    expect(
      matchesSpecFilters(
        { supported_form_factors: ["ATX"], color: "Black" },
        "case",
        { supported_form_factors: ["atx"], color: ["Black"] },
      ),
    ).toBe(true);
    expect(
      matchesSpecFilters(
        { supported_form_factors: ["ATX"], color: "White" },
        "case",
        { supported_form_factors: ["atx"], color: ["Black"] },
      ),
    ).toBe(false);
  });

  it("supports toggles (wifi, modular, includes_cooler) and requires boolean true", () => {
    const boards = [
      row({ brand: "ASUS", specs: { socket: "AM5", wifi: true } }),
      row({ brand: "MSI", specs: { socket: "AM5", wifi: false } }),
      row({ brand: "Gigabyte", specs: { socket: "LGA1700", wifi: "true" } }),
    ];
    const result = facetsFor("motherboard", boards, { spec: { wifi: ["1"] } });
    expect(result.total).toBe(1);
    const wifi = group(result, "wifi");
    expect(wifi.label).toBe("Wi-Fi");
    expect(wifi.kind).toBe("toggle");
    expect(wifi.options).toEqual([{ value: "1", label: "Wi-Fi", count: 1, selected: true }]);
    // Socket applies the wifi selection and keeps zero-count options visible.
    expect(optionMap(group(result, "socket"))).toMatchObject({
      AM5: { count: 1, selected: false },
      LGA1700: { count: 0, selected: false },
    });

    const cpu = facetsFor("processor", [
      row({ specs: { includes_cooler: true, cores: 6, tdp_w: 65 } }),
      row({ specs: { includes_cooler: false, cores: 8, tdp_w: 105 } }),
    ]);
    expect(group(cpu, "includes_cooler").options).toEqual([
      { value: "1", label: "Includes cooler", count: 1, selected: false },
    ]);
    expect(group(cpu, "cores").options.map((o) => [o.value, o.count])).toEqual([
      ["le4", 0],
      ["5-6", 1],
      ["7-8", 1],
      ["9-12", 0],
      ["13-16", 0],
      ["ge17", 0],
    ]);
    expect(group(cpu, "tdp_w").options.map((o) => [o.value, o.count])).toEqual([
      ["le65", 1],
      ["66-95", 0],
      ["96-125", 1],
      ["ge126", 0],
    ]);

    const psu = facetsFor("psu", [
      row({ specs: { wattage: 650, modular: true } }),
      row({ specs: { wattage: 750, modular: false } }),
    ]);
    expect(group(psu, "modular").options).toEqual([{ value: "1", label: "Fully modular", count: 1, selected: false }]);
    expect(group(psu, "wattage").options.map((o) => [o.value, o.count])).toEqual([
      ["le450", 0],
      ["451-650", 1],
      ["651-850", 1],
      ["ge851", 0],
    ]);

    expect(matchesSpecFilters({ wifi: true }, "motherboard", { wifi: ["1"] })).toBe(true);
    expect(matchesSpecFilters({ wifi: false }, "motherboard", { wifi: ["1"] })).toBe(false);
    expect(matchesSpecFilters({ wifi: "true" }, "motherboard", { wifi: ["1"] })).toBe(false);
    expect(matchesSpecFilters({ modular: true }, "psu", { modular: ["1"] })).toBe(true);
    expect(matchesSpecFilters({ modular: 1 }, "psu", { modular: ["1"] })).toBe(false);
  });

  it("builds fixed price buckets with exact selected detection and price min/max", () => {
    const rows = [
      row({ price: 4999, specs: { type: "DDR4" } }),
      row({ price: 5000, specs: { type: "DDR5" } }),
      row({ price: 14999, specs: { type: "DDR5" } }),
      row({ price: 30000, specs: { type: "DDR5" } }),
      row({ price: 120000, specs: { type: "DDR5" } }),
    ];
    const result = facetsFor("ram", rows, { minPrice: 5000, maxPrice: 14999 });
    expect(result.total).toBe(2);
    expect(result.price.min).toBe(4999);
    expect(result.price.max).toBe(120000);
    expect(result.price.buckets.map((b) => [b.value, b.label, b.count, b.selected, b.min, b.max])).toEqual([
      ["under5k", "Under ৳5,000", 1, false, null, 4999],
      ["5k-15k", "৳5,000–14,999", 2, true, 5000, 14999],
      ["15k-30k", "৳15,000–29,999", 0, false, 15000, 29999],
      ["30k-60k", "৳30,000–59,999", 1, false, 30000, 59999],
      ["60k-120k", "৳60,000–119,999", 0, false, 60000, 119999],
      ["over120k", "৳120,000+", 1, false, 120000, null],
    ]);
    // Spec counts apply the price selection (DDR4 option stays visible with count 0).
    expect(optionMap(group(result, "type"))).toMatchObject({
      DDR5: { count: 2, selected: false },
      DDR4: { count: 0, selected: false },
    });

    // Selected only when both bounds equal a bucket's bounds exactly (null = absent param).
    expect(facetsFor("ram", rows, { minPrice: 5000 }).price.buckets.filter((b) => b.selected)).toEqual([]);
    expect(facetsFor("ram", rows, { maxPrice: 4999 }).price.buckets.filter((b) => b.selected).map((b) => b.value)).toEqual([
      "under5k",
    ]);
    expect(
      facetsFor("ram", rows, { minPrice: 120000 }).price.buckets.filter((b) => b.selected).map((b) => b.value),
    ).toEqual(["over120k"]);

    const empty = facetsFor("ram", []);
    expect(empty.price.min).toBeNull();
    expect(empty.price.max).toBeNull();
    expect(empty.price.buckets.every((b) => b.count === 0 && !b.selected)).toBe(true);
  });

  it("builds fixed rating thresholds with selected detection on minRating", () => {
    const rows = [4.6, 4.5, 4.0, 3.9, 3.5, 3.4].map((ratingAvg) => row({ ratingAvg }));

    const result = facetsFor("ram", rows, { minRating: 4 });
    expect(result.total).toBe(3);
    expect(result.ratings).toEqual([
      { value: "4.5", label: "4.5 & up", count: 2, selected: false },
      { value: "4", label: "4.0 & up", count: 3, selected: true },
      { value: "3.5", label: "3.5 & up", count: 5, selected: false },
    ]);

    // Rating counts ignore minRating, so they stay the same for any threshold.
    const fourPointFive = facetsFor("ram", rows, { minRating: 4.5 });
    expect(fourPointFive.total).toBe(2);
    expect(fourPointFive.ratings.map((r) => [r.value, r.count, r.selected])).toEqual([
      ["4.5", 2, true],
      ["4", 3, false],
      ["3.5", 5, false],
    ]);
    expect(facetsFor("ram", rows, { minRating: 3.5 }).ratings.find((r) => r.selected)?.value).toBe("3.5");
    expect(facetsFor("ram", rows, { minRating: 3 }).ratings.some((r) => r.selected)).toBe(false);
  });

  it("counts availability disjunctively and treats only live deals as on offer", () => {
    const rows = [
      // live deal (future end), in stock
      row({ stock: 4, price: 9000, compareAtPrice: 10000, dealEndsAt: "2026-06-02T00:00:00.000Z" }),
      // live deal with no end date, out of stock
      row({ stock: 0, price: 9000, compareAtPrice: 10000, dealEndsAt: null }),
      // expired deal, in stock
      row({ stock: 2, price: 9000, compareAtPrice: 10000, dealEndsAt: "2026-05-01T00:00:00.000Z" }),
      // compare_at_price not greater than price -> not a deal
      row({ stock: 1, price: 9000, compareAtPrice: 9000, dealEndsAt: null }),
      // Date instance ending in the future, in stock
      row({ stock: 3, price: 8000, compareAtPrice: 9500, dealEndsAt: new Date("2026-06-01T13:00:00.000Z") }),
      // no compare_at_price, in stock
      row({ stock: 6, price: 7000, compareAtPrice: null, dealEndsAt: null }),
    ];

    const onOfferOnly = facetsFor("ram", rows, { onOffer: true });
    expect(onOfferOnly.total).toBe(3);
    expect(onOfferOnly.availability).toEqual({
      inStock: { count: 2, selected: false },
      onOffer: { count: 3, selected: true },
    });

    const inStockOnly = facetsFor("ram", rows, { inStock: true });
    expect(inStockOnly.total).toBe(5);
    expect(inStockOnly.availability).toEqual({
      inStock: { count: 5, selected: true },
      onOffer: { count: 2, selected: false },
    });

    const both = facetsFor("ram", rows, { inStock: true, onOffer: true });
    expect(both.total).toBe(2);
    expect(both.availability).toEqual({
      inStock: { count: 2, selected: true },
      onOffer: { count: 2, selected: true },
    });

    // `now` is injectable: once the Date-ended deal expires only two deals remain.
    const later = facetsFor("ram", rows, { onOffer: true }, new Date("2026-06-01T13:30:00.000Z"));
    expect(later.total).toBe(2);
    expect(later.availability.onOffer.count).toBe(2);
    expect(facetsFor("ram", rows, {}).availability).toEqual({
      inStock: { count: 5, selected: false },
      onOffer: { count: 3, selected: false },
    });
  });

  it("parses spec query params per category config", () => {
    expect(
      parseSpecFilters("ram", {
        "spec.type": "DDR5, ddr4,,DDR5",
        "spec.capacity_gb": "17-32, bogus, 17-32",
        "spec.speed_mhz": ["3201-5600", "6001-9999", "5601-6000"],
        "spec.modules": " 2 , 2 ,, ",
        "spec.unknown": "x",
        page: "2",
      }),
    ).toEqual({
      type: ["DDR5", "ddr4"],
      capacity_gb: ["17-32"],
      speed_mhz: ["3201-5600", "5601-6000"],
      modules: ["2"],
    });

    // Toggles keep only "1"/"true" and normalise to "1".
    expect(parseSpecFilters("motherboard", { "spec.wifi": "true" })).toEqual({ wifi: ["1"] });
    expect(parseSpecFilters("motherboard", { "spec.wifi": "1" })).toEqual({ wifi: ["1"] });
    expect(parseSpecFilters("motherboard", { "spec.wifi": "false,0" })).toEqual({});
    expect(parseSpecFilters("psu", { "spec.modular": "0,true" })).toEqual({ modular: ["1"] });
    expect(parseSpecFilters("processor", { "spec.includes_cooler": "1" })).toEqual({ includes_cooler: ["1"] });

    // Unknown keys, invalid values, empty values and unknown/null categories are dropped.
    expect(parseSpecFilters("ram", { "spec.kind": "nvme_ssd" })).toEqual({});
    expect(parseSpecFilters("ram", { "spec.type": " , " })).toEqual({});
    expect(parseSpecFilters("motherboard", { "spec.m2_slots": "le1,ge2,bogus" })).toEqual({ m2_slots: ["le1", "ge2"] });
    expect(parseSpecFilters(null, { "spec.type": "DDR5" })).toEqual({});
    expect(parseSpecFilters("keyboard", { "spec.type": "DDR5" })).toEqual({});
    expect(parseSpecFilters("ram", {})).toEqual({});
  });

  it("returns no spec groups for categories without a spec config", () => {
    const rows = [row({ brand: "Logitech", price: 3500, stock: 2, specs: {} })];
    const keyboard = facetsFor("keyboard", rows);
    expect(keyboard.specs).toEqual([]);
    expect(keyboard.total).toBe(1);
    expect(keyboard.brands).toEqual([{ value: "Logitech", label: "Logitech", count: 1, selected: false }]);
    expect(keyboard.price.buckets.some((b) => b.selected)).toBe(false);

    const noCategory = computeCatalogFacets({ rows, category: null, filters: emptyFilters(), now: NOW });
    expect(noCategory.category).toBeNull();
    expect(noCategory.specs).toEqual([]);
    expect(noCategory.total).toBe(1);

    expect(matchesSpecFilters({ kind: "air" }, null, { kind: ["air"] })).toBe(true);
    expect(matchesSpecFilters({ kind: "air" }, "keyboard", { kind: ["air"] })).toBe(true);
  });

  it("keeps selected options with zero count, sorted selected first", () => {
    const rows = [
      row({ brand: "G.Skill", price: 6000, stock: 1, ratingAvg: 3.6, specs: { type: "DDR4", capacity_gb: 8, speed_mhz: 3200, modules: 2 } }),
      row({ brand: "Kingston", price: 20000, stock: 1, ratingAvg: 4.0, specs: { type: "DDR4", capacity_gb: 32, speed_mhz: 3600, modules: 1 } }),
    ];
    const result = facetsFor("ram", rows, {
      brands: ["Corsair"],
      spec: { type: ["DDR5"], capacity_gb: ["ge33", "le8"], speed_mhz: ["ge6001"] },
      minRating: 4.5,
      minPrice: 5000,
      maxPrice: 14999,
      inStock: true,
      onOffer: true, // no live deals in the fixture
    });
    expect(result.total).toBe(0);

    // Selected brand absent from scope stays listed first with count 0.
    expect(result.brands).toEqual([
      { value: "Corsair", label: "Corsair", count: 0, selected: true },
      { value: "G.Skill", label: "G.Skill", count: 0, selected: false },
      { value: "Kingston", label: "Kingston", count: 0, selected: false },
    ]);

    const type = group(result, "type");
    expect(type.options[0]).toEqual({ value: "DDR5", label: "DDR5", count: 0, selected: true });
    expect(optionMap(type)).toMatchObject({
      DDR4: { count: 0, selected: false },
      DDR5: { count: 0, selected: true },
    });

    // Buckets keep config order and flag every selected bucket, even at zero.
    expect(group(result, "capacity_gb").options.map((o) => [o.value, o.count, o.selected])).toEqual([
      ["le8", 0, true],
      ["9-16", 0, false],
      ["17-32", 0, false],
      ["ge33", 0, true],
    ]);
    expect(group(result, "speed_mhz").options.map((o) => [o.value, o.count, o.selected])).toEqual([
      ["le3200", 0, false],
      ["3201-5600", 0, false],
      ["5601-6000", 0, false],
      ["ge6001", 0, true],
    ]);

    expect(result.ratings.map((r) => [r.value, r.selected, r.count])).toEqual([
      ["4.5", true, 0],
      ["4", false, 0],
      ["3.5", false, 0],
    ]);
    expect(result.price.buckets.filter((b) => b.selected).map((b) => b.value)).toEqual(["5k-15k"]);
    expect(result.price.min).toBe(6000);
    expect(result.price.max).toBe(20000);
    expect(result.availability).toEqual({
      inStock: { count: 0, selected: true },
      onOffer: { count: 0, selected: true },
    });

    // Selected term absent from rows uses valueLabels / fallback labels.
    const modules = optionMap(group(facetsFor("ram", rows, { spec: { modules: ["4", "2"] } }), "modules"));
    expect(modules["4"]).toEqual({ value: "4", label: "4 modules", count: 0, selected: true });
    expect(modules["2"]).toEqual({ value: "2", label: "Dual module", count: 1, selected: true });
    expect(modules["1"]).toMatchObject({ label: "Single module", count: 1, selected: false });
  });

  it("groups duplicate brand casing, picks the most common spelling and sorts options", () => {
    const rows = [
      row({ brand: "Corsair" }),
      row({ brand: "CORSAIR" }),
      row({ brand: "CORSAIR" }),
      row({ brand: "corsair" }),
      row({ brand: "G.Skill" }),
      row({ brand: "G.Skill" }),
      row({ brand: "AMD" }),
      row({ brand: null }),
      row({ brand: "   " }),
    ];
    const result = facetsFor("ram", rows, {});
    expect(result.total).toBe(9);
    expect(result.brands).toEqual([
      { value: "CORSAIR", label: "CORSAIR", count: 4, selected: false },
      { value: "G.Skill", label: "G.Skill", count: 2, selected: false },
      { value: "AMD", label: "AMD", count: 1, selected: false },
    ]);

    // Case-insensitive selection keeps stored spelling, marks selected and sorts first.
    const selected = facetsFor("ram", rows, { brands: ["amd", "g.skill"] });
    expect(selected.total).toBe(3);
    expect(selected.brands).toEqual([
      { value: "G.Skill", label: "G.Skill", count: 2, selected: true },
      { value: "AMD", label: "AMD", count: 1, selected: true },
      { value: "CORSAIR", label: "CORSAIR", count: 4, selected: false },
    ]);
  });

  it("matches bucket filters inclusively with OR within a group and AND across groups", () => {
    const specs = { capacity_gb: 32, speed_mhz: 6000, type: "DDR5", modules: 2 };
    expect(matchesSpecFilters(specs, "ram", { capacity_gb: ["17-32"] })).toBe(true);
    expect(matchesSpecFilters(specs, "ram", { capacity_gb: ["9-16", "17-32"] })).toBe(true);
    expect(matchesSpecFilters(specs, "ram", { capacity_gb: ["ge33"] })).toBe(false);
    expect(matchesSpecFilters({ capacity_gb: 8 }, "ram", { capacity_gb: ["le8"] })).toBe(true);
    expect(matchesSpecFilters({ capacity_gb: 9 }, "ram", { capacity_gb: ["9-16"] })).toBe(true);
    expect(matchesSpecFilters({ capacity_gb: 16 }, "ram", { capacity_gb: ["9-16"] })).toBe(true);
    expect(matchesSpecFilters({ capacity_gb: 17 }, "ram", { capacity_gb: ["9-16"] })).toBe(false);
    expect(matchesSpecFilters({ capacity_gb: 32 }, "ram", { capacity_gb: ["17-32"] })).toBe(true);
    expect(matchesSpecFilters({ capacity_gb: 33 }, "ram", { capacity_gb: ["ge33"] })).toBe(true);
    expect(matchesSpecFilters({ capacity_gb: 33 }, "ram", { capacity_gb: ["17-32"] })).toBe(false);

    // Missing / non-finite / non-numeric values never match a bucket selection.
    expect(matchesSpecFilters({}, "ram", { capacity_gb: ["le8"] })).toBe(false);
    expect(matchesSpecFilters({ capacity_gb: "unknown" }, "ram", { capacity_gb: ["le8"] })).toBe(false);
    expect(matchesSpecFilters({ capacity_gb: Number.NaN }, "ram", { capacity_gb: ["le8"] })).toBe(false);
    expect(matchesSpecFilters({ capacity_gb: Number.POSITIVE_INFINITY }, "ram", { capacity_gb: ["ge33"] })).toBe(false);

    // AND across groups; terms compare stringified numbers case-insensitively.
    expect(matchesSpecFilters(specs, "ram", { capacity_gb: ["17-32"], speed_mhz: ["5601-6000"], type: ["ddr5"] })).toBe(true);
    expect(matchesSpecFilters(specs, "ram", { capacity_gb: ["17-32"], speed_mhz: ["le3200"] })).toBe(false);
    expect(matchesSpecFilters(specs, "ram", { modules: ["2"] })).toBe(true);
    expect(matchesSpecFilters({ modules: 2 }, "ram", { modules: ["2"] })).toBe(true);
    expect(matchesSpecFilters({ type: "DDR5" }, "ram", { type: ["DDR5", "DDR4"] })).toBe(true);
    expect(matchesSpecFilters({ type: "DDR5" }, "ram", { type: ["DDR4"] })).toBe(false);
    // Unknown spec keys are ignored (not part of the category facet config).
    expect(matchesSpecFilters({}, "ram", { bogus: ["1"] })).toBe(true);
    expect(matchesSpecFilters({}, "ram", {})).toBe(true);
  });
});
