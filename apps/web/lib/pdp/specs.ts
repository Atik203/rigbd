import type { ProductDetail } from "@/lib/api";

/** Keys shown first in the buy box key-spec strip. */
export const PDP_KEY_SPECS: Record<string, string[]> = {
  processor: ["cores", "threads", "socket", "boost_clock_ghz", "tdp_w", "includes_cooler"],
  motherboard: ["socket", "chipset", "form_factor", "ram_type", "m2_slots", "wifi"],
  ram: ["type", "capacity_gb", "speed_mhz", "modules", "cas_latency"],
  "graphics-card": ["chipset", "vram_gb", "length_mm", "tdp_w", "recommended_psu_w"],
  storage: ["kind", "capacity_gb", "interface", "form_factor"],
  psu: ["wattage", "efficiency", "modular", "form_factor"],
  case: ["supported_form_factors", "max_gpu_length_mm", "max_cooler_height_mm", "radiator_support"],
  cooler: ["kind", "height_mm", "tdp_rating_w", "supported_sockets"],
  laptop: ["cpu_model", "ram_gb", "storage_gb", "display_inch", "gpu_model"],
  monitor: ["size_inch", "resolution", "refresh_hz", "panel_type"],
};

export interface PdpStoryConfig {
  storyTitle: string;
  storyNav: string;
  storyIntro: string;
}

export const PDP_STORY_CONFIG: Record<string, PdpStoryConfig> = {
  "graphics-card": {
    storyTitle: "What the numbers mean on a graphics card",
    storyNav: "Card story",
    storyIntro: "Video memory, board power, recommended PSU and physical length — the four figures that decide whether a card fits and runs well in your build.",
  },
  processor: {
    storyTitle: "Inside the processor",
    storyNav: "Cores & clocks",
    storyIntro: "Cores handle parallel work, clocks set burst speed, and socket plus power draw decide what the rest of the build needs.",
  },
  monitor: {
    storyTitle: "Reading the panel",
    storyNav: "The panel",
    storyIntro: "Resolution sets how much fits on screen, refresh rate sets how smoothly motion updates, and panel type shapes contrast and viewing angles.",
  },
  ram: {
    storyTitle: "Memory speed, explained",
    storyNav: "Memory",
    storyIntro: "Capacity decides how many apps stay open comfortably; speed and latency decide how quickly data moves.",
  },
  motherboard: {
    storyTitle: "The board everything plugs into",
    storyNav: "Platform",
    storyIntro: "Socket, chipset, memory type and form factor are the compatibility anchors — check them before any other part.",
  },
  psu: {
    storyTitle: "Sizing the power supply",
    storyNav: "Power",
    storyIntro: "Wattage covers the load, efficiency sets how much grid power is wasted as heat, and modular cabling keeps the case tidy.",
  },
  case: {
    storyTitle: "Will your parts fit?",
    storyNav: "Clearance",
    storyIntro: "GPU length, cooler height, radiator support and form factor are the hard limits of any case.",
  },
  cooler: {
    storyTitle: "Cooling capacity and fit",
    storyNav: "Cooling",
    storyIntro: "Socket support, height or radiator size, and thermal rating decide whether a cooler fits and keeps temperatures in check.",
  },
  storage: {
    storyTitle: "Capacity and interface",
    storyNav: "Storage",
    storyIntro: "Drive type, interface and form factor determine how fast storage is and where it can be installed.",
  },
  laptop: {
    storyTitle: "The whole machine at a glance",
    storyNav: "The machine",
    storyIntro: "Processor, graphics, memory, storage and screen size define what a laptop can handle day to day.",
  },
};

export const DEFAULT_STORY_CONFIG: PdpStoryConfig = {
  storyTitle: "What to look for before you buy",
  storyNav: "Buying guide",
  storyIntro: "A few practical checks that matter more than marketing specs.",
};

export interface GuideCard {
  title: string;
  body: string;
}

/** Practical buying guide cards for categories that do not ship structured specs. */
export const CATEGORY_GUIDES: Record<string, GuideCard[]> = {
  keyboard: [
    { title: "Switch feel", body: "Mechanical switches come in linear, tactile and clicky types; membrane keyboards are softer and quieter. Pick by how loud and how firm you like the keys." },
    { title: "Layout & size", body: "Check whether you need a numpad, arrow cluster and dedicated media keys for the desk space you have." },
    { title: "Connection", body: "Wired is plug-and-play, 2.4 GHz wireless suits gaming, and Bluetooth is convenient when pairing with several devices." },
  ],
  mouse: [
    { title: "Shape & grip", body: "Match the mouse size and shape to your hand and grip style — palm, claw or fingertip." },
    { title: "Sensor & polling", body: "A stable sensor and a polling rate that suits your play matter more than a high DPI number alone." },
    { title: "Wired or wireless", body: "Wired never needs charging; 2.4 GHz wireless removes cable drag for fast movement." },
  ],
  headset: [
    { title: "Comfort for long sessions", body: "Ear-cup size, padding and clamp force decide how a headset feels after an hour." },
    { title: "Microphone", body: "Check whether the microphone is boom-mounted or detachable if you will use it for calls or streaming." },
    { title: "Connectivity", body: "3.5 mm wired works with almost everything; USB and wireless options add features such as surround sound or noise cancelling." },
  ],
  gamepad: [
    { title: "Layout", body: "Offset analogue sticks suit most PC games; check button and trigger placement against what you play." },
    { title: "Connectivity", body: "USB-C, a 2.4 GHz dongle or Bluetooth — confirm the controller works with your PC and phone." },
    { title: "Extra buttons", body: "Back paddles and programmable buttons help in competitive games if you will use them." },
  ],
  mousepad: [
    { title: "Size", body: "Measure the desk area you want to cover — a large desk mat fits keyboard and mouse together." },
    { title: "Surface", body: "Control surfaces add stopping friction; speed surfaces let the mouse glide faster." },
    { title: "Edges & base", body: "Stitched edges last longer, and a rubber base keeps the pad flat." },
  ],
  speaker: [
    { title: "Power & room size", body: "Match output to the room; desktop speakers are fine for near-field listening." },
    { title: "Connection", body: "3.5 mm, USB or Bluetooth — pick what your PC, phone or TV can output." },
    { title: "Extras", body: "Check for a built-in battery, microphone or lighting if you plan to move it around." },
  ],
  earbuds: [
    { title: "Fit & comfort", body: "Ear-tip shape and weight decide how long you can wear them comfortably." },
    { title: "Connection", body: "Bluetooth latency matters for gaming; multipoint is useful if you switch between phone and laptop." },
    { title: "Battery & ANC", body: "Look at battery life including the charging case, and whether noise cancelling is worth it for your commute." },
  ],
  microphone: [
    { title: "Pickup pattern", body: "Cardioid rejects noise from behind the mic; omnidirectional picks up more of the room." },
    { title: "Connection", body: "USB is plug-and-play; XLR microphones need an audio interface." },
    { title: "Mounting", body: "A shock mount or boom arm reduces desk vibrations and handling noise." },
  ],
  smartwatch: [
    { title: "Phone compatibility", body: "Confirm the watch pairs with your phone model and operating system." },
    { title: "Battery life", body: "Check battery life with the features you plan to use — calls, GPS or continuous tracking." },
    { title: "Display & sensors", body: "Decide between AMOLED and LCD, and check the health sensors you actually want." },
  ],
  iem: [
    { title: "Fit & tips", body: "A good ear-tip seal affects bass and isolation as much as the driver inside." },
    { title: "Driver type", body: "Dynamic, balanced-armature and hybrid drivers each have a character; specs alone rarely tell the full story." },
    { title: "Cable & connection", body: "Detachable cables last longer. Check whether the plug matches your phone, laptop or DAC." },
  ],
};

export const DEFAULT_GUIDE: GuideCard[] = [
  { title: "Check compatibility", body: "Make sure the product matches the rest of your setup before ordering." },
  { title: "Compare a few options", body: "Filter the department by brand and price to see what else is available." },
  { title: "Read the specs", body: "Every listed specification on this page comes from the catalog record for this product." },
];

/* ------------------------------------------------------------------ */
/* Spec metadata, formatting and grouping                              */
/* ------------------------------------------------------------------ */

type SpecFormatter = (value: unknown, category: string) => string;

interface SpecMeta {
  label: string;
  group: string;
  format?: SpecFormatter;
}

const GROUP_ORDER = [
  "performance",
  "platform",
  "memory",
  "display",
  "power",
  "physical",
  "cooling",
  "storage",
  "connectivity",
  "other",
] as const;

export const GROUP_LABELS: Record<string, string> = {
  performance: "Performance",
  platform: "Platform & expansion",
  memory: "Memory",
  display: "Display",
  power: "Power",
  physical: "Size & clearance",
  cooling: "Cooling",
  storage: "Storage",
  connectivity: "Connectivity",
  other: "Other details",
};

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

const withUnit = (unit: string): SpecFormatter => (value) => {
  const n = asNumber(value);
  if (n === null) return String(value);
  const num = Number.isInteger(n) ? n.toLocaleString("en-IN") : n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return `${num} ${unit}`;
};

const boolYesNo: SpecFormatter = (value) => (value === true ? "Yes" : value === false ? "No" : String(value));

const listJoin: SpecFormatter = (value) => {
  if (Array.isArray(value)) return value.map(String).join(", ");
  return String(value);
};

function prettyKind(value: unknown, category: string): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "—";
  const map: Record<string, string> = {
    sata_ssd: "SATA SSD",
    nvme_ssd: "NVMe SSD",
    nvme: "NVMe SSD",
    hdd: "Hard drive",
    ssd: "SSD",
    air: "Air cooler",
    liquid: "Liquid cooler",
    aio: "All-in-one liquid cooler",
  };
  if (category === "cooler") return map[raw.toLowerCase()] ?? raw.replaceAll("_", " ");
  if (category === "storage") return map[raw.toLowerCase()] ?? raw.replaceAll("_", " ").toUpperCase();
  return raw.replaceAll("_", " ");
}

function formatCapacityGb(value: unknown, category: string): string {
  const n = asNumber(value);
  if (n === null) return String(value);
  if (category === "storage" && n >= 1000 && n % 1000 === 0) return `${n / 1000} TB`;
  return `${n.toLocaleString("en-IN")} GB`;
}

function formatClock(value: unknown): string {
  const n = asNumber(value);
  if (n === null) return String(value);
  return `${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })} GHz`;
}

function formatResolution(value: unknown): string {
  const text = String(value ?? "").trim();
  const m = /^(\d+)\s*[x×]\s*(\d+)$/i.exec(text);
  if (!m) return text || "—";
  const w = Number(m[1]);
  const h = Number(m[2]);
  const label = w >= 3840 ? "4K UHD" : w >= 2560 ? "QHD" : w >= 1920 ? "FHD" : null;
  return label ? `${text} (${label})` : text;
}

function formatIgpu(value: unknown): string {
  if (value === true) return "Yes";
  if (value === false || value === null || value === undefined) return "No";
  const text = String(value).trim();
  if (!text || /^(none|no|false|n\/a)$/i.test(text)) return "No";
  return text;
}

function formatModular(value: unknown): string {
  if (value === true) return "Fully modular";
  if (value === false) return "Non-modular";
  return String(value);
}

const SPEC_META: Record<string, SpecMeta> = {
  // CPU
  cores: { label: "Cores", group: "performance", format: (v) => String(asNumber(v) ?? v) },
  threads: { label: "Threads", group: "performance", format: (v) => String(asNumber(v) ?? v) },
  base_clock_ghz: { label: "Base clock", group: "performance", format: formatClock },
  boost_clock_ghz: { label: "Boost clock", group: "performance", format: formatClock },
  igpu: { label: "Integrated graphics", group: "performance", format: formatIgpu },
  socket: { label: "CPU socket", group: "platform" },
  chipset: { label: "Chipset", group: "platform" },
  // Motherboard
  ram_type: { label: "Memory type", group: "memory" },
  max_ram_speed_mhz: { label: "Max memory speed", group: "memory", format: withUnit("MHz") },
  m2_slots: { label: "M.2 slots", group: "platform" },
  sata_ports: { label: "SATA ports", group: "platform" },
  wifi: { label: "Wi-Fi", group: "connectivity", format: boolYesNo },
  // RAM
  type: { label: "Memory type", group: "memory" },
  capacity_gb: { label: "Capacity", group: "memory", format: formatCapacityGb },
  speed_mhz: { label: "Speed", group: "memory", format: withUnit("MT/s") },
  modules: { label: "Modules", group: "memory", format: (v) => String(v) },
  cas_latency: { label: "CAS latency", group: "memory", format: (v) => `CL${v}` },
  // GPU
  vram_gb: { label: "Video memory", group: "performance", format: withUnit("GB") },
  length_mm: { label: "Card length", group: "physical", format: withUnit("mm") },
  tdp_w: { label: "Power draw (TDP)", group: "power", format: withUnit("W") },
  recommended_psu_w: { label: "Recommended PSU", group: "power", format: withUnit("W") },
  // Storage / cooler kind
  kind: { label: "Type", group: "other", format: prettyKind },
  interface: { label: "Interface", group: "storage" },
  // PSU
  wattage: { label: "Wattage", group: "power", format: withUnit("W") },
  efficiency: { label: "80 PLUS rating", group: "power" },
  modular: { label: "Modular cabling", group: "power", format: formatModular },
  // Case
  supported_form_factors: { label: "Supported form factors", group: "physical", format: listJoin },
  max_gpu_length_mm: { label: "Max GPU length", group: "physical", format: withUnit("mm") },
  max_cooler_height_mm: { label: "Max cooler height", group: "physical", format: withUnit("mm") },
  radiator_support: {
    label: "Radiator support",
    group: "cooling",
    format: (v) => (Array.isArray(v) ? `${v.map(String).join(", ")} mm` : String(v)),
  },
  psu_form_factor: { label: "PSU form factor", group: "power" },
  color: { label: "Colour", group: "physical" },
  // Cooler
  height_mm: { label: "Height", group: "physical", format: withUnit("mm") },
  radiator_mm: { label: "Radiator size", group: "cooling", format: withUnit("mm") },
  tdp_rating_w: { label: "Thermal rating", group: "cooling", format: withUnit("W") },
  supported_sockets: { label: "Supported sockets", group: "platform", format: listJoin },
  // Laptop
  cpu_model: { label: "Processor", group: "performance" },
  gpu_model: { label: "Graphics", group: "performance" },
  ram_gb: { label: "Memory", group: "memory", format: withUnit("GB") },
  storage_gb: { label: "Storage", group: "storage", format: formatCapacityGb },
  display_inch: { label: "Display size", group: "display", format: withUnit("inch") },
  // Monitor
  size_inch: { label: "Screen size", group: "display", format: withUnit("inch") },
  panel_type: { label: "Panel type", group: "display" },
  resolution: { label: "Resolution", group: "display", format: formatResolution },
  refresh_hz: { label: "Refresh rate", group: "display", format: withUnit("Hz") },
  // Generic motherboard/misc
  form_factor: { label: "Form factor", group: "physical" },
};

/** Category-specific grouping overrides where a shared key means something different. */
const CATEGORY_GROUP_OVERRIDES: Record<string, Record<string, string>> = {
  storage: {
    kind: "storage",
    capacity_gb: "storage",
    interface: "storage",
    form_factor: "storage",
  },
  cooler: {
    kind: "cooling",
    height_mm: "physical",
    radiator_mm: "physical",
    tdp_rating_w: "cooling",
    supported_sockets: "platform",
  },
  graphics_card_placeholder: {},
};

const CATEGORY_SPEC_ORDER: Record<string, string[]> = {
  processor: ["cores", "threads", "base_clock_ghz", "boost_clock_ghz", "igpu", "socket", "tdp_w", "includes_cooler"],
  motherboard: ["socket", "chipset", "form_factor", "ram_type", "max_ram_speed_mhz", "m2_slots", "sata_ports", "wifi"],
  ram: ["type", "capacity_gb", "speed_mhz", "modules", "cas_latency"],
  "graphics-card": ["chipset", "vram_gb", "tdp_w", "recommended_psu_w", "length_mm"],
  storage: ["kind", "capacity_gb", "interface", "form_factor"],
  psu: ["wattage", "efficiency", "modular", "form_factor"],
  case: ["supported_form_factors", "max_gpu_length_mm", "max_cooler_height_mm", "radiator_support", "psu_form_factor", "color"],
  cooler: ["kind", "height_mm", "radiator_mm", "tdp_rating_w", "supported_sockets"],
  laptop: ["cpu_model", "gpu_model", "ram_gb", "storage_gb", "display_inch"],
  monitor: ["size_inch", "resolution", "refresh_hz", "panel_type"],
};

export function specLabel(key: string, category = ""): string {
  const meta = SPEC_META[key];
  if (!meta) return key.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());
  if (key === "kind" && category) {
    if (category === "storage") return "Drive type";
    if (category === "cooler") return "Cooler type";
  }
  if (key === "tdp_w" && category === "graphics-card") return "Board power";
  return meta.label;
}

export function formatSpecValue(key: string, value: unknown, category = ""): string {
  if (value === null || value === undefined || value === "") return "—";
  const meta = SPEC_META[key];
  if (key === "kind") return prettyKind(value, category);
  if (meta?.format) return meta.format(value, category);
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function groupFor(key: string, category: string): string {
  return CATEGORY_GROUP_OVERRIDES[category]?.[key] ?? SPEC_META[key]?.group ?? "other";
}

export interface SpecRow {
  key: string;
  label: string;
  value: string;
}

export interface SpecGroup {
  id: string;
  label: string;
  rows: SpecRow[];
}

/** Grouped, formatted specification sheet including an "At a glance" facts group. */
export function buildSpecGroups(product: ProductDetail): SpecGroup[] {
  const category = product.category_slug;
  const specs = product.specs ?? {};
  const knownOrder = CATEGORY_SPEC_ORDER[category];
  const keys = Object.keys(specs).filter((k) => specs[k] !== null && specs[k] !== undefined && specs[k] !== "");
  const orderedKeys =
    knownOrder !== undefined
      ? [...knownOrder.filter((k) => keys.includes(k)), ...keys.filter((k) => !knownOrder.includes(k))]
      : keys;

  const atGlance: SpecRow[] = [
    { key: "__brand", label: "Brand", value: product.brand ?? "Unbranded" },
    { key: "__category", label: "Department", value: product.category_name },
    { key: "__seller", label: "Sold by", value: product.seller_shop_name ?? "RigBd" },
    {
      key: "__stock",
      label: "Availability",
      value: product.stock > 0 ? `${product.stock} in stock` : "Out of stock",
    },
  ];

  const groups: SpecGroup[] = [{ id: "glance", label: "At a glance", rows: atGlance }];

  const buckets = new Map<string, SpecRow[]>();
  for (const key of orderedKeys) {
    const group = groupFor(key, category);
    const rows = buckets.get(group) ?? [];
    rows.push({ key, label: specLabel(key, category), value: formatSpecValue(key, specs[key], category) });
    buckets.set(group, rows);
  }

  for (const groupId of GROUP_ORDER) {
    const rows = buckets.get(groupId);
    if (rows && rows.length > 0) {
      groups.push({ id: `spec-${groupId}`, label: GROUP_LABELS[groupId] ?? groupId, rows });
    }
  }
  return groups;
}

/** Key-spec tiles for the buy box: known keys first, then any extra specs. */
export function keySpecsFor(product: ProductDetail): Array<{ key: string; label: string; value: string }> {
  const specs = product.specs ?? {};
  const present = Object.keys(specs).filter((k) => specs[k] !== null && specs[k] !== undefined && specs[k] !== "");
  if (present.length === 0) return [];
  const preferred = PDP_KEY_SPECS[product.category_slug] ?? [];
  const ordered = [...preferred.filter((k) => present.includes(k)), ...present.filter((k) => !preferred.includes(k))];
  return ordered.slice(0, 6).map((key) => ({
    key,
    label: specLabel(key, product.category_slug),
    value: formatSpecValue(key, specs[key], product.category_slug),
  }));
}
