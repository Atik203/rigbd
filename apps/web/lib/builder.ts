/** Manual PC Builder — shared types, slot metadata and draft (de)serialisation helpers. */

export const SLOT_KEYS = [
  "processor",
  "motherboard",
  "ram",
  "storage",
  "graphics-card",
  "psu",
  "case",
  "cooler",
] as const;

export type SlotKey = (typeof SLOT_KEYS)[number];

/** Categories that accept more than one part (RAM kits, storage drives). */
export const MULTI_SLOT_KEYS = ["ram", "storage"] as const;
export const MAX_MULTI = 4;

export function isMultiSlot(key: SlotKey): boolean {
  return key === "ram" || key === "storage";
}

/**
 * Builder selection by slot. RAM and storage hold an ordered list of IDs
 * (primary first, up to MAX_MULTI); other slots hold a single ID.
 */
export type PartsSelection = Partial<Record<SlotKey, string | string[]>>;

/** Ordered IDs selected for a slot (empty array when the slot is unfilled). */
export function slotIds(parts: PartsSelection, key: SlotKey): string[] {
  const value = parts[key];
  if (!value) return [];
  return Array.isArray(value) ? value.filter(Boolean) : [value];
}

/** Immutable update for one slot; non-multi slots keep a single ID, multi slots an ordered list. */
export function setSlotIds(parts: PartsSelection, key: SlotKey, ids: string[]): PartsSelection {
  const next: PartsSelection = { ...parts };
  const clean = ids.filter(Boolean);
  if (!clean.length) delete next[key];
  else if (isMultiSlot(key)) next[key] = clean.slice(0, MAX_MULTI);
  else next[key] = clean[0];
  return next;
}

export const GPU_PROFILES = new Set(["gaming", "editing", "streaming", "3d"]);

export const USE_PROFILES: Array<{ value: string; label: string; gpu: boolean; hint: string }> = [
  { value: "general", label: "General / everyday", gpu: false, hint: "Browsing, media and office work — a graphics card is optional." },
  { value: "office", label: "Office & study", gpu: false, hint: "Documents, spreadsheets and classes — a graphics card is optional." },
  { value: "coding", label: "Coding / programming", gpu: false, hint: "Development and VMs — a graphics card is optional." },
  { value: "gaming", label: "Gaming", gpu: true, hint: "A graphics card is required for gaming builds." },
  { value: "editing", label: "Video / photo editing", gpu: true, hint: "A graphics card is required for editing builds." },
  { value: "streaming", label: "Live streaming", gpu: true, hint: "A graphics card is required for streaming builds." },
  { value: "3d", label: "3D / rendering", gpu: true, hint: "A graphics card is required for 3D and rendering." },
];

export function profileLabel(value: string): string {
  return USE_PROFILES.find((p) => p.value === value)?.label ?? "General / everyday";
}

export function profileRequiresGpu(value: string): boolean {
  return GPU_PROFILES.has(value);
}

export interface SlotMeta {
  key: SlotKey;
  label: string;
  short: string;
  guidance: string;
}

export const SLOT_META: Record<SlotKey, SlotMeta> = {
  processor: {
    key: "processor",
    label: "Processor",
    short: "processor",
    guidance: "The CPU sets your socket and memory platform — pick it first.",
  },
  motherboard: {
    key: "motherboard",
    label: "Motherboard",
    short: "motherboard",
    guidance: "Must match the CPU socket and the RAM type.",
  },
  ram: {
    key: "ram",
    label: "Memory (RAM)",
    short: "memory",
    guidance: "Match the motherboard: DDR4 or DDR5. Add up to 4 kits — every kit must match the board's memory type.",
  },
  storage: {
    key: "storage",
    label: "Storage",
    short: "storage",
    guidance: "NVMe needs an M.2 slot; SATA needs a SATA port. Add up to 4 drives — RigCheck counts slots and ports.",
  },
  "graphics-card": {
    key: "graphics-card",
    label: "Graphics Card",
    short: "graphics card",
    guidance: "Check the card length against the case and its PSU recommendation.",
  },
  psu: {
    key: "psu",
    label: "Power Supply",
    short: "power supply",
    guidance: "Covers CPU + GPU load; the form factor must fit the case.",
  },
  case: {
    key: "case",
    label: "Case",
    short: "case",
    guidance: "Must fit the motherboard, GPU length and cooler height.",
  },
  cooler: {
    key: "cooler",
    label: "CPU Cooler",
    short: "CPU cooler",
    guidance: "Needs CPU socket support — optional if the CPU includes a cooler.",
  },
};

export function slotLabel(key: string): string {
  return SLOT_META[key as SlotKey]?.label ?? key.replace(/-/g, " ");
}

/**
 * Serialise the selection for the shareable `?parts=` query.
 * Single-part selections keep the compact positional form (8 comma-separated
 * slots). When any multi slot holds 2+ entries the keyed form is used instead,
 * e.g. `processor:<id>,ram:<id>,ram:<id>,storage:<id>`.
 */
export function partsToQuery(parts: PartsSelection): string {
  const ids = (key: SlotKey) => slotIds(parts, key);
  const hasMulti = MULTI_SLOT_KEYS.some((key) => ids(key).length > 1);
  if (hasMulti) {
    const tokens: string[] = [];
    for (const key of SLOT_KEYS) for (const id of ids(key)) tokens.push(`${key}:${id}`);
    return tokens.join(",");
  }
  const list = SLOT_KEYS.map((key) => ids(key)[0] ?? "");
  return list.some(Boolean) ? list.join(",") : "";
}

/**
 * Inverse of partsToQuery. Understands the legacy positional list (8 slots or
 * a plain ID list) and the keyed form (repeated `ram:` / `storage:` keys keep
 * their order, up to MAX_MULTI).
 */
export function queryToParts(value: string | null | undefined): PartsSelection {
  if (!value) return {};
  const tokens = value.split(",").map((t) => t.trim()).filter(Boolean);
  const out: PartsSelection = {};
  const keyed = tokens.some((t) => t.includes(":"));
  if (keyed) {
    for (const token of tokens) {
      const sep = token.indexOf(":");
      if (sep < 0) continue;
      const key = token.slice(0, sep) as SlotKey;
      const id = token.slice(sep + 1).trim();
      if (!SLOT_KEYS.includes(key) || !id || id.length > 64) continue;
      if (isMultiSlot(key)) {
        const current = slotIds(out, key);
        if (current.length < MAX_MULTI) out[key] = [...current, id];
      } else {
        out[key] = id;
      }
    }
    return out;
  }
  if (tokens.length === SLOT_KEYS.length) {
    SLOT_KEYS.forEach((key, i) => {
      const id = tokens[i];
      if (id) out[key] = id;
    });
    return out;
  }
  tokens.forEach((id, i) => {
    const key = SLOT_KEYS[i];
    if (key) out[key] = id;
  });
  return out;
}

// ---- API shapes for the manual builder ----------------------------------------

export type RigCheckStatus = "pass" | "fail" | "pending" | "info";

export interface RigCheckCheck {
  id: string;
  rule: string;
  title: string;
  status: RigCheckStatus;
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

export interface BuilderCheckItem {
  category: SlotKey;
  categoryLabel: string;
  /** 0 = primary part for the slot, 1.. = additional RAM kit / storage drive. */
  slotIndex?: number;
  productId: string;
  name: string;
  slug: string | null;
  brand: string | null;
  price: number;
  stock: number;
  imageUrl: string | null;
  specs: Record<string, unknown>;
  reason: string;
}

export interface BuildCheckView {
  ok: boolean;
  checks: RigCheckCheck[];
  summary: RigCheckSummary;
  missing: string[];
  errors: string[];
  estimatedWattage: number;
  gpuRecommendedPsuW: number | null;
  recommendedPsuW: number;
  itemCount: number;
  total: number;
}

export interface BuilderCheckResponse extends BuildCheckView {
  required: string[];
  budgetBdt: number | null;
  budgetDelta: number | null;
  requireGpu: boolean;
  items: BuilderCheckItem[];
  unavailableIds: string[];
}

export interface ChooserField {
  key: string;
  label: string;
  kind: "select" | "min" | "max" | "toggle" | "contains";
  unit?: string;
  options?: string[];
}

export interface ChooserItem {
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  imageUrls: string[];
  ratingAvg: number;
  ratingCount: number;
  specs: Record<string, unknown>;
  categorySlug: SlotKey;
  reason: string;
  compatible: boolean;
  reasons: string[];
  selected: boolean;
  createdAt: string;
}

export interface ChooserResponse {
  category: SlotKey;
  categoryLabel: string;
  items: ChooserItem[];
  total: number;
  page: number;
  pageSize: number;
  compatibleTotal: number;
  fields: ChooserField[];
  brands: string[];
}

export function chooserItemToCheckItem(item: ChooserItem): BuilderCheckItem {
  return {
    category: item.categorySlug,
    categoryLabel: SLOT_META[item.categorySlug]?.label ?? item.categorySlug,
    productId: item.id,
    name: item.name,
    slug: item.slug,
    brand: item.brand,
    price: item.price,
    stock: item.stock,
    imageUrl: item.imageUrls[0] ?? null,
    specs: item.specs,
    reason: item.reason,
  };
}

const SPEC_WORDS: Record<string, string> = {
  cpu: "CPU", gpu: "GPU", vram: "VRAM", tdp: "TDP", psu: "PSU", atx: "ATX", matx: "mATX", itx: "ITX",
  wifi: "Wi-Fi", nvme: "NVMe", ssd: "SSD", hdd: "HDD", aio: "AIO", rgb: "RGB", mhz: "MHz", ghz: "GHz",
  gb: "GB", tb: "TB", mm: "mm", m2: "M.2", ddr4: "DDR4", ddr5: "DDR5", sata: "SATA", usb: "USB",
  pcie: "PCIe", tlc: "TLC", dram: "DRAM", argb: "ARGB", oc: "OC", sfx: "SFX",
};

export function prettySpecKey(key: string): string {
  return key
    .split("_")
    .map((part) => SPEC_WORDS[part.toLowerCase()] ?? (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(" ");
}

export function prettySpecValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === null || value === undefined || value === "") return "—";
  return String(value).replace(/_/g, " ");
}
