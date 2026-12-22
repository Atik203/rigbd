/**
 * Pure catalog-facet definitions and computation.
 *
 * No DB, env or IO imports here: the route loads the scoped product rows
 * (active + approved, category, search query) and this module builds the facet
 * payload with disjunctive counts — every group applies all active filters
 * except its own selection.
 */

export type FacetKind = "terms" | "buckets" | "toggle";

export interface CatalogFacetOption {
  value: string;
  label: string;
  count: number;
  selected: boolean;
}

export interface CatalogFacetGroup {
  key: string;
  label: string;
  kind: FacetKind;
  options: CatalogFacetOption[];
}

export interface PriceBucketOption extends CatalogFacetOption {
  min: number | null;
  max: number | null;
}

export interface CatalogFacets {
  total: number;
  category: { slug: string; name: string } | null;
  brands: CatalogFacetOption[];
  specs: CatalogFacetGroup[];
  price: { min: number | null; max: number | null; buckets: PriceBucketOption[] };
  ratings: CatalogFacetOption[];
  availability: { inStock: { count: number; selected: boolean }; onOffer: { count: number; selected: boolean } };
}

export interface FacetRow {
  id?: string;
  brand: string | null;
  price: number;
  compareAtPrice: number | null;
  dealEndsAt: string | Date | null;
  stock: number;
  ratingAvg: number;
  specs: Record<string, unknown>;
}

export interface CatalogFacetFilters {
  brands: string[];
  minPrice: number | null;
  maxPrice: number | null;
  minRating: number | null;
  inStock: boolean;
  onOffer: boolean;
  spec: Record<string, string[]>;
}

export interface ComputeCatalogFacetsArgs {
  rows: FacetRow[];
  category: { slug: string; name: string } | null;
  filters: CatalogFacetFilters;
  now?: Date;
}

// ------------------------------------------------------------ facet config

interface BucketDef {
  id: string;
  label: string;
  min: number | null;
  max: number | null;
}

type SpecFieldDef =
  | { key: string; label: string; kind: "terms"; valueLabels?: Record<string, string> }
  | { key: string; label: string; kind: "buckets"; buckets: BucketDef[] }
  | { key: string; label: string; kind: "toggle"; toggleLabel: string };

function maxBucket(id: string, label: string, max: number): BucketDef {
  return { id, label, min: null, max };
}

function rangeBucket(id: string, label: string, min: number, max: number): BucketDef {
  return { id, label, min, max };
}

function minBucket(id: string, label: string, min: number): BucketDef {
  return { id, label, min, max: null };
}

const PRICE_BUCKETS: BucketDef[] = [
  maxBucket("under5k", "Under ৳5,000", 4999),
  rangeBucket("5k-15k", "৳5,000–14,999", 5000, 14999),
  rangeBucket("15k-30k", "৳15,000–29,999", 15000, 29999),
  rangeBucket("30k-60k", "৳30,000–59,999", 30000, 59999),
  rangeBucket("60k-120k", "৳60,000–119,999", 60000, 119999),
  minBucket("over120k", "৳120,000+", 120000),
];

const RATING_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "4.5", label: "4.5 & up" },
  { value: "4", label: "4.0 & up" },
  { value: "3.5", label: "3.5 & up" },
];

const CATEGORY_SPECS: Record<string, SpecFieldDef[]> = {
  processor: [
    { key: "socket", label: "Socket", kind: "terms" },
    {
      key: "cores",
      label: "Cores",
      kind: "buckets",
      buckets: [
        maxBucket("le4", "4 or fewer", 4),
        rangeBucket("5-6", "5–6 cores", 5, 6),
        rangeBucket("7-8", "7–8 cores", 7, 8),
        rangeBucket("9-12", "9–12 cores", 9, 12),
        rangeBucket("13-16", "13–16 cores", 13, 16),
        minBucket("ge17", "17+ cores", 17),
      ],
    },
    {
      key: "tdp_w",
      label: "TDP",
      kind: "buckets",
      buckets: [
        maxBucket("le65", "65W or less", 65),
        rangeBucket("66-95", "66–95W", 66, 95),
        rangeBucket("96-125", "96–125W", 96, 125),
        minBucket("ge126", "126W+", 126),
      ],
    },
    { key: "includes_cooler", label: "Includes cooler", kind: "toggle", toggleLabel: "Includes cooler" },
  ],
  motherboard: [
    { key: "socket", label: "Socket", kind: "terms" },
    { key: "ram_type", label: "Memory type", kind: "terms" },
    { key: "form_factor", label: "Form factor", kind: "terms" },
    {
      key: "m2_slots",
      label: "M.2 slots",
      kind: "buckets",
      buckets: [maxBucket("le1", "1 slot", 1), minBucket("ge2", "2+ slots", 2)],
    },
    { key: "wifi", label: "Wi-Fi", kind: "toggle", toggleLabel: "Wi-Fi" },
  ],
  ram: [
    { key: "type", label: "Memory type", kind: "terms" },
    {
      key: "capacity_gb",
      label: "Capacity",
      kind: "buckets",
      buckets: [
        maxBucket("le8", "8GB or less", 8),
        rangeBucket("9-16", "9–16GB", 9, 16),
        rangeBucket("17-32", "17–32GB", 17, 32),
        minBucket("ge33", "33GB+", 33),
      ],
    },
    {
      key: "speed_mhz",
      label: "Speed",
      kind: "buckets",
      buckets: [
        maxBucket("le3200", "Up to 3200MHz", 3200),
        rangeBucket("3201-5600", "3201–5600MHz", 3201, 5600),
        rangeBucket("5601-6000", "5601–6000MHz", 5601, 6000),
        minBucket("ge6001", "6001MHz+", 6001),
      ],
    },
    {
      key: "modules",
      label: "Modules",
      kind: "terms",
      valueLabels: { "1": "Single module", "2": "Dual module" },
    },
  ],
  "graphics-card": [
    { key: "chipset", label: "Chipset", kind: "terms" },
    {
      key: "vram_gb",
      label: "VRAM",
      kind: "buckets",
      buckets: [
        maxBucket("le8", "8GB or less", 8),
        rangeBucket("9-12", "9–12GB", 9, 12),
        rangeBucket("13-16", "13–16GB", 13, 16),
        minBucket("ge17", "17GB+", 17),
      ],
    },
    {
      key: "length_mm",
      label: "Card length",
      kind: "buckets",
      buckets: [
        maxBucket("le200", "Up to 200mm", 200),
        rangeBucket("201-250", "201–250mm", 201, 250),
        rangeBucket("251-300", "251–300mm", 251, 300),
        minBucket("ge301", "301mm+", 301),
      ],
    },
    {
      key: "recommended_psu_w",
      label: "Recommended PSU",
      kind: "buckets",
      buckets: [
        maxBucket("le550", "Up to 550W", 550),
        rangeBucket("551-750", "551–750W", 551, 750),
        minBucket("ge751", "751W+", 751),
      ],
    },
  ],
  storage: [
    {
      key: "kind",
      label: "Drive type",
      kind: "terms",
      valueLabels: { nvme_ssd: "NVMe SSD", sata_ssd: "SATA SSD", hdd: "HDD" },
    },
    {
      key: "capacity_gb",
      label: "Capacity",
      kind: "buckets",
      buckets: [
        maxBucket("le512", "512GB or less", 512),
        rangeBucket("513-1024", "513GB–1TB", 513, 1024),
        rangeBucket("1025-2048", "1–2TB", 1025, 2048),
        rangeBucket("2049-4096", "2–4TB", 2049, 4096),
        minBucket("ge4097", "4TB+", 4097),
      ],
    },
  ],
  psu: [
    {
      key: "wattage",
      label: "Wattage",
      kind: "buckets",
      buckets: [
        maxBucket("le450", "450W or less", 450),
        rangeBucket("451-650", "451–650W", 451, 650),
        rangeBucket("651-850", "651–850W", 651, 850),
        minBucket("ge851", "851W+", 851),
      ],
    },
    { key: "efficiency", label: "Efficiency", kind: "terms" },
    { key: "modular", label: "Fully modular", kind: "toggle", toggleLabel: "Fully modular" },
  ],
  case: [
    {
      key: "supported_form_factors",
      label: "Supports board",
      kind: "terms",
      valueLabels: { ATX: "ATX", mATX: "mATX", ITX: "ITX", "E-ATX": "E-ATX" },
    },
    { key: "color", label: "Colour", kind: "terms" },
    {
      key: "max_gpu_length_mm",
      label: "Max GPU length",
      kind: "buckets",
      buckets: [
        maxBucket("le280", "Up to 280mm", 280),
        rangeBucket("281-320", "281–320mm", 281, 320),
        rangeBucket("321-350", "321–350mm", 321, 350),
        minBucket("ge351", "351mm+", 351),
      ],
    },
  ],
  cooler: [
    {
      key: "kind",
      label: "Cooler type",
      kind: "terms",
      valueLabels: { air: "Air cooler", aio: "Liquid AIO" },
    },
    { key: "supported_sockets", label: "Supports socket", kind: "terms" },
    {
      key: "height_mm",
      label: "Height",
      kind: "buckets",
      buckets: [
        maxBucket("le120", "Up to 120mm", 120),
        rangeBucket("121-150", "121–150mm", 121, 150),
        rangeBucket("151-170", "151–170mm", 151, 170),
        minBucket("ge171", "171mm+", 171),
      ],
    },
  ],
  laptop: [
    {
      key: "ram_gb",
      label: "Memory",
      kind: "buckets",
      buckets: [
        maxBucket("le8", "8GB or less", 8),
        rangeBucket("9-16", "9–16GB", 9, 16),
        rangeBucket("17-32", "17–32GB", 17, 32),
        minBucket("ge33", "33GB+", 33),
      ],
    },
    {
      key: "storage_gb",
      label: "Storage",
      kind: "buckets",
      buckets: [
        maxBucket("le256", "256GB or less", 256),
        rangeBucket("257-512", "257–512GB", 257, 512),
        rangeBucket("513-1024", "513GB–1TB", 513, 1024),
        minBucket("ge1025", "1TB+", 1025),
      ],
    },
    {
      key: "display_inch",
      label: "Screen size",
      kind: "buckets",
      buckets: [
        maxBucket("le14", '14" or smaller', 14),
        rangeBucket("14.1-15.6", '14.1–15.6"', 14.1, 15.6),
        minBucket("ge15.7", '15.7" or larger', 15.7),
      ],
    },
  ],
  monitor: [
    {
      key: "size_inch",
      label: "Screen size",
      kind: "buckets",
      buckets: [
        maxBucket("le24", 'Up to 24"', 24),
        rangeBucket("24.1-27", '24.1–27"', 24.1, 27),
        rangeBucket("27.1-32", '27.1–32"', 27.1, 32),
        minBucket("ge32.1", '32.1"+', 32.1),
      ],
    },
    {
      key: "resolution",
      label: "Resolution",
      kind: "terms",
      valueLabels: {
        "1920x1080": "1080p (1920×1080)",
        "2560x1440": "1440p (2560×1440)",
        "3840x2160": "4K (3840×2160)",
        "1600x900": "900p (1600×900)",
        "1366x768": "768p (1366×768)",
      },
    },
    {
      key: "refresh_hz",
      label: "Refresh rate",
      kind: "buckets",
      buckets: [
        maxBucket("le60", "60Hz or less", 60),
        rangeBucket("61-100", "61–100Hz", 61, 100),
        rangeBucket("101-144", "101–144Hz", 101, 144),
        rangeBucket("145-165", "145–165Hz", 145, 165),
        minBucket("ge166", "166Hz+", 166),
      ],
    },
  ],
};

const FALLBACK_VALUE_LABELS: Record<string, string> = {
  nvme_ssd: "NVMe SSD",
  sata_ssd: "SATA SSD",
  hdd: "HDD",
  air: "Air cooler",
  aio: "Liquid AIO",
};

function getSpecFields(categorySlug: string | null): SpecFieldDef[] | null {
  if (!categorySlug) return null;
  return Object.hasOwn(CATEGORY_SPECS, categorySlug) ? CATEGORY_SPECS[categorySlug] : null;
}

// ------------------------------------------------------------ value helpers

function queryStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "number" || typeof value === "boolean") return [String(value)];
  if (Array.isArray(value)) return value.flatMap((item) => queryStrings(item));
  return [];
}

/** Stringify a scalar spec value for term grouping; returns null for non-terms values. */
function stringifyTermValue(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value === "boolean") return value ? "true" : "false";
  return null;
}

function labelForTerm(field: { key: string; valueLabels?: Record<string, string> }, value: string): string {
  const labels = field.valueLabels;
  if (labels) {
    if (Object.hasOwn(labels, value)) return labels[value];
    const lower = value.toLowerCase();
    for (const [key, label] of Object.entries(labels)) {
      if (key.toLowerCase() === lower) return label;
    }
  }
  // Numeric module counts beyond the configured labels, e.g. "4" -> "4 modules".
  if (field.key === "modules" && /^\d+$/.test(value)) return `${value} modules`;
  if (Object.hasOwn(FALLBACK_VALUE_LABELS, value)) return FALLBACK_VALUE_LABELS[value];
  const lower = value.toLowerCase();
  if (Object.hasOwn(FALLBACK_VALUE_LABELS, lower)) return FALLBACK_VALUE_LABELS[lower];
  if (value.includes("_")) return value.split("_").filter(Boolean).join(" ");
  return value;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function inBucket(n: number, bucket: { min: number | null; max: number | null }): boolean {
  if (!Number.isFinite(n)) return false;
  if (bucket.min !== null && n < bucket.min) return false;
  if (bucket.max !== null && n > bucket.max) return false;
  return true;
}

function valueMatchesTerm(value: unknown, wanted: Set<string>): boolean {
  if (Array.isArray(value)) return value.some((item) => valueMatchesTerm(item, wanted));
  if (typeof value === "boolean") {
    return value ? wanted.has("true") || wanted.has("1") : wanted.has("false") || wanted.has("0");
  }
  if (typeof value === "string") return wanted.has(value.trim().toLowerCase());
  if (typeof value === "number") return Number.isFinite(value) && wanted.has(String(value));
  return false;
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function compareOptions(a: CatalogFacetOption, b: CatalogFacetOption): number {
  if (a.selected !== b.selected) return a.selected ? -1 : 1;
  if (a.count !== b.count) return b.count - a.count;
  const al = a.label.toLowerCase();
  const bl = b.label.toLowerCase();
  if (al !== bl) return al < bl ? -1 : 1;
  if (a.label !== b.label) return a.label < b.label ? -1 : 1;
  return a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
}

/** Pick the most common stored spelling from a spelling -> occurrences map (deterministic tie-break). */
function pickDisplaySpelling(spellings: Map<string, number>): string {
  let best = "";
  let bestCount = -1;
  for (const [spelling, count] of spellings) {
    if (count > bestCount || (count === bestCount && spelling < best)) {
      best = spelling;
      bestCount = count;
    }
  }
  return best;
}

// ------------------------------------------------------------ public helpers

/**
 * Extract config-driven `spec.<key>` filters from a raw query object.
 * Unknown categories/keys/values are ignored; toggle values normalise to "1".
 */
export function parseSpecFilters(
  categorySlug: string | null,
  query: Record<string, unknown>,
): Record<string, string[]> {
  const fields = getSpecFields(categorySlug);
  if (!fields) return {};
  const fieldsByKey = new Map(fields.map((field) => [field.key, field]));
  const result: Record<string, string[]> = {};

  for (const [queryKey, rawValue] of Object.entries(query)) {
    if (!queryKey.startsWith("spec.")) continue;
    const fieldKey = queryKey.slice("spec.".length);
    const field = fieldsByKey.get(fieldKey);
    if (!field) continue;

    const tokens = queryStrings(rawValue)
      .flatMap((part) => part.split(","))
      .map((part) => part.trim())
      .filter((part) => part !== "");
    if (tokens.length === 0) continue;

    if (field.kind === "terms") {
      const seen = new Set<string>();
      const values: string[] = [];
      for (const token of tokens) {
        const key = token.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        values.push(token);
      }
      if (values.length > 0) result[fieldKey] = values;
    } else if (field.kind === "buckets") {
      const bucketIds = new Map(field.buckets.map((bucket) => [bucket.id.toLowerCase(), bucket.id]));
      const seen = new Set<string>();
      const values: string[] = [];
      for (const token of tokens) {
        const id = bucketIds.get(token.toLowerCase());
        if (!id || seen.has(id)) continue;
        seen.add(id);
        values.push(id);
      }
      if (values.length > 0) result[fieldKey] = values;
    } else {
      const enabled = tokens.some((token) => {
        const lower = token.toLowerCase();
        return lower === "1" || lower === "true";
      });
      if (enabled) result[fieldKey] = ["1"];
    }
  }

  return result;
}

/** True when the product specs match ALL selected facet groups (OR within a group). */
export function matchesSpecFilters(
  specs: Record<string, unknown>,
  categorySlug: string | null,
  selected: Record<string, string[]>,
): boolean {
  const fields = getSpecFields(categorySlug);
  if (!fields) return true;

  for (const field of fields) {
    const rawSelected = selected[field.key];
    if (!rawSelected || rawSelected.length === 0) continue;
    const value = specs[field.key];

    if (field.kind === "terms") {
      const wanted = new Set(
        rawSelected
          .map((v) => v.trim().toLowerCase())
          .filter((v) => v !== ""),
      );
      if (wanted.size === 0) continue;
      if (!valueMatchesTerm(value, wanted)) return false;
    } else if (field.kind === "buckets") {
      const ids = new Set(
        rawSelected
          .map((v) => v.trim().toLowerCase())
          .filter((v) => v !== ""),
      );
      const active = field.buckets.filter((bucket) => ids.has(bucket.id.toLowerCase()));
      if (active.length === 0) continue;
      const numeric = toFiniteNumber(value);
      if (numeric === null) return false;
      if (!active.some((bucket) => inBucket(numeric, bucket))) return false;
    } else {
      if (rawSelected.includes("1") && value !== true) return false;
    }
  }

  return true;
}

// ------------------------------------------------------------ facet computation

interface PreparedFilters {
  brandKeys: Set<string>;
  brandSelections: string[];
  minPrice: number | null;
  maxPrice: number | null;
  minRating: number | null;
  inStock: boolean;
  onOffer: boolean;
  spec: Record<string, string[]>;
}

interface FilterSkip {
  brands?: boolean;
  price?: boolean;
  rating?: boolean;
  inStock?: boolean;
  onOffer?: boolean;
  specKey?: string;
}

function prepareFilters(filters: CatalogFacetFilters): PreparedFilters {
  const brandKeys = new Set<string>();
  const brandSelections: string[] = [];
  for (const raw of filters.brands ?? []) {
    if (typeof raw !== "string") continue;
    const display = raw.trim();
    if (display === "") continue;
    const key = display.toLowerCase();
    if (brandKeys.has(key)) continue;
    brandKeys.add(key);
    brandSelections.push(display);
  }
  return {
    brandKeys,
    brandSelections,
    minPrice: finiteOrNull(filters.minPrice),
    maxPrice: finiteOrNull(filters.maxPrice),
    minRating: finiteOrNull(filters.minRating),
    inStock: Boolean(filters.inStock),
    onOffer: Boolean(filters.onOffer),
    spec: filters.spec ?? {},
  };
}

function isLiveDeal(row: FacetRow, nowMs: number): boolean {
  if (row.compareAtPrice === null || row.compareAtPrice === undefined) return false;
  if (!(row.compareAtPrice > row.price)) return false;
  if (row.dealEndsAt === null || row.dealEndsAt === undefined) return true;
  const endsAtMs = row.dealEndsAt instanceof Date ? row.dealEndsAt.getTime() : new Date(row.dealEndsAt).getTime();
  return Number.isFinite(endsAtMs) && endsAtMs > nowMs;
}

function rowMatchesFilters(
  row: FacetRow,
  categorySlug: string | null,
  filters: PreparedFilters,
  nowMs: number,
  skip: FilterSkip = {},
): boolean {
  if (!skip.brands && filters.brandKeys.size > 0) {
    const brand = typeof row.brand === "string" ? row.brand.trim().toLowerCase() : "";
    if (brand === "" || !filters.brandKeys.has(brand)) return false;
  }
  if (!skip.price) {
    if (filters.minPrice !== null && row.price < filters.minPrice) return false;
    if (filters.maxPrice !== null && row.price > filters.maxPrice) return false;
  }
  if (!skip.rating && filters.minRating !== null && row.ratingAvg < filters.minRating) return false;
  if (!skip.inStock && filters.inStock && !(row.stock > 0)) return false;
  if (!skip.onOffer && filters.onOffer && !isLiveDeal(row, nowMs)) return false;

  if (skip.specKey === undefined) {
    if (!matchesSpecFilters(row.specs ?? {}, categorySlug, filters.spec)) return false;
  } else {
    const otherSpecs: Record<string, string[]> = {};
    for (const [key, values] of Object.entries(filters.spec)) {
      if (key === skip.specKey) continue;
      otherSpecs[key] = values;
    }
    if (!matchesSpecFilters(row.specs ?? {}, categorySlug, otherSpecs)) return false;
  }
  return true;
}

function rowBrandKey(row: FacetRow): { key: string; display: string } | null {
  if (typeof row.brand !== "string") return null;
  const display = row.brand.trim();
  if (display === "") return null;
  return { key: display.toLowerCase(), display };
}

function buildBrandFacets(
  rows: FacetRow[],
  categorySlug: string | null,
  filters: PreparedFilters,
  nowMs: number,
): CatalogFacetOption[] {
  // Canonical spelling (most common stored casing) comes from the whole scope.
  const spellingsByKey = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const brand = rowBrandKey(row);
    if (!brand) continue;
    let spellings = spellingsByKey.get(brand.key);
    if (!spellings) {
      spellings = new Map<string, number>();
      spellingsByKey.set(brand.key, spellings);
    }
    spellings.set(brand.display, (spellings.get(brand.display) ?? 0) + 1);
  }

  // Disjunctive counts: brands apply every filter except the brand selection.
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!rowMatchesFilters(row, categorySlug, filters, nowMs, { brands: true })) continue;
    const brand = rowBrandKey(row);
    if (!brand) continue;
    counts.set(brand.key, (counts.get(brand.key) ?? 0) + 1);
  }

  const brands: CatalogFacetOption[] = [];
  for (const [key, spellings] of spellingsByKey) {
    const display = pickDisplaySpelling(spellings);
    brands.push({
      value: display,
      label: display,
      count: counts.get(key) ?? 0,
      selected: filters.brandKeys.has(key),
    });
  }

  // Selected brands stay visible even when absent from the scope rows (count 0).
  const addedKeys = new Set<string>();
  for (const selection of filters.brandSelections) {
    const key = selection.toLowerCase();
    if (spellingsByKey.has(key) || addedKeys.has(key)) continue;
    addedKeys.add(key);
    brands.push({ value: selection, label: selection, count: 0, selected: true });
  }

  return brands.sort(compareOptions);
}

export function computeCatalogFacets(args: ComputeCatalogFacetsArgs): CatalogFacets {
  const { rows, category, filters } = args;
  const nowMs = (args.now ?? new Date()).getTime();
  const categorySlug = category?.slug ?? null;
  const prepared = prepareFilters(filters);
  const fields = getSpecFields(categorySlug);

  let total = 0;
  for (const row of rows) {
    if (rowMatchesFilters(row, categorySlug, prepared, nowMs)) total += 1;
  }

  const brands = buildBrandFacets(rows, categorySlug, prepared, nowMs);

  const specs: CatalogFacetGroup[] = [];
  if (fields) {
    for (const field of fields) {
      const selectedValues = prepared.spec[field.key] ?? [];
      const skip: FilterSkip = { specKey: field.key };

      if (field.kind === "terms") {
        // Distinct values come from the whole scope; counts ignore this group's selection.
        const spellingsByKey = new Map<string, Map<string, number>>();
        for (const row of rows) {
          const raw = (row.specs ?? {})[field.key];
          const items = Array.isArray(raw) ? raw : [raw];
          for (const item of items) {
            const text = stringifyTermValue(item);
            if (text === null) continue;
            const key = text.toLowerCase();
            let spellings = spellingsByKey.get(key);
            if (!spellings) {
              spellings = new Map<string, number>();
              spellingsByKey.set(key, spellings);
            }
            spellings.set(text, (spellings.get(text) ?? 0) + 1);
          }
        }

        const counts = new Map<string, number>();
        for (const row of rows) {
          if (!rowMatchesFilters(row, categorySlug, prepared, nowMs, skip)) continue;
          const raw = (row.specs ?? {})[field.key];
          const items = Array.isArray(raw) ? raw : [raw];
          const rowKeys = new Set<string>();
          for (const item of items) {
            const text = stringifyTermValue(item);
            if (text !== null) rowKeys.add(text.toLowerCase());
          }
          for (const key of rowKeys) counts.set(key, (counts.get(key) ?? 0) + 1);
        }

        const selectedKeys = new Set(
          selectedValues
            .map((v) => v.trim().toLowerCase())
            .filter((v) => v !== ""),
        );
        const optionByKey = new Map<string, CatalogFacetOption>();
        for (const [key, spellings] of spellingsByKey) {
          const value = pickDisplaySpelling(spellings);
          optionByKey.set(key, {
            value,
            label: labelForTerm(field, value),
            count: counts.get(key) ?? 0,
            selected: selectedKeys.has(key),
          });
        }
        // Selected values not present in rows stay visible with count 0.
        for (const rawSelection of selectedValues) {
          const value = rawSelection.trim();
          if (value === "") continue;
          const key = value.toLowerCase();
          if (optionByKey.has(key)) continue;
          optionByKey.set(key, {
            value,
            label: labelForTerm(field, value),
            count: 0,
            selected: true,
          });
        }
        specs.push({
          key: field.key,
          label: field.label,
          kind: field.kind,
          options: [...optionByKey.values()].sort(compareOptions),
        });
      } else if (field.kind === "buckets") {
        const selectedIds = new Set(
          selectedValues
            .map((v) => v.trim().toLowerCase())
            .filter((v) => v !== ""),
        );
        const groupRows = rows.filter((row) => rowMatchesFilters(row, categorySlug, prepared, nowMs, skip));
        const options: CatalogFacetOption[] = field.buckets.map((bucket) => {
          let count = 0;
          for (const row of groupRows) {
            const numeric = toFiniteNumber((row.specs ?? {})[field.key]);
            if (numeric !== null && inBucket(numeric, bucket)) count += 1;
          }
          return {
            value: bucket.id,
            label: bucket.label,
            count,
            selected: selectedIds.has(bucket.id.toLowerCase()),
          };
        });
        specs.push({ key: field.key, label: field.label, kind: field.kind, options });
      } else {
        let count = 0;
        for (const row of rows) {
          if (!rowMatchesFilters(row, categorySlug, prepared, nowMs, skip)) continue;
          if ((row.specs ?? {})[field.key] === true) count += 1;
        }
        specs.push({
          key: field.key,
          label: field.label,
          kind: field.kind,
          options: [
            {
              value: "1",
              label: field.toggleLabel,
              count,
              selected: selectedValues.includes("1"),
            },
          ],
        });
      }
    }
  }

  // Price range over the whole scope + fixed buckets (disjunctive vs price selection).
  let minPriceSeen: number | null = null;
  let maxPriceSeen: number | null = null;
  for (const row of rows) {
    if (!Number.isFinite(row.price)) continue;
    if (minPriceSeen === null || row.price < minPriceSeen) minPriceSeen = row.price;
    if (maxPriceSeen === null || row.price > maxPriceSeen) maxPriceSeen = row.price;
  }
  const priceRows = rows.filter((row) => rowMatchesFilters(row, categorySlug, prepared, nowMs, { price: true }));
  const priceBuckets: PriceBucketOption[] = PRICE_BUCKETS.map((bucket) => {
    let count = 0;
    for (const row of priceRows) {
      if (inBucket(row.price, bucket)) count += 1;
    }
    return {
      value: bucket.id,
      label: bucket.label,
      count,
      selected: prepared.minPrice === bucket.min && prepared.maxPrice === bucket.max,
      min: bucket.min,
      max: bucket.max,
    };
  });

  // Fixed rating thresholds (disjunctive vs minRating).
  const ratingRows = rows.filter((row) => rowMatchesFilters(row, categorySlug, prepared, nowMs, { rating: true }));
  const ratings: CatalogFacetOption[] = RATING_OPTIONS.map((option) => {
    const threshold = Number(option.value);
    let count = 0;
    for (const row of ratingRows) {
      if (row.ratingAvg >= threshold) count += 1;
    }
    return {
      value: option.value,
      label: option.label,
      count,
      selected: prepared.minRating !== null && Number(prepared.minRating) === threshold,
    };
  });

  // Availability counts are each disjunctive vs their own toggle.
  let inStockCount = 0;
  let onOfferCount = 0;
  for (const row of rows) {
    if (row.stock > 0 && rowMatchesFilters(row, categorySlug, prepared, nowMs, { inStock: true })) inStockCount += 1;
    if (isLiveDeal(row, nowMs) && rowMatchesFilters(row, categorySlug, prepared, nowMs, { onOffer: true })) onOfferCount += 1;
  }

  return {
    total,
    category: category ? { slug: category.slug, name: category.name } : null,
    brands,
    specs,
    price: { min: minPriceSeen, max: maxPriceSeen, buckets: priceBuckets },
    ratings,
    availability: {
      inStock: { count: inStockCount, selected: prepared.inStock },
      onOffer: { count: onOfferCount, selected: prepared.onOffer },
    },
  };
}
