import {
  AudioLines,
  Box,
  CircuitBoard,
  Cpu,
  Ear,
  Fan,
  Gamepad2,
  Gpu,
  HardDrive,
  Headphones,
  Keyboard,
  Laptop,
  MemoryStick,
  Mic,
  Monitor,
  MonitorPlay,
  Mouse,
  Package,
  PlugZap,
  RectangleHorizontal,
  Speaker,
  Watch,
  type LucideIcon,
} from "lucide-react";

export interface CategoryMeta {
  slug: string;
  /** Plural label used in navigation. */
  label: string;
  /** Singular label used in breadcrumbs and row headers. */
  shortLabel: string;
  /** Short descriptor for the mega menu. */
  blurb: string;
  /** One sentence for catalog mastheads. */
  tagline: string;
  icon: LucideIcon;
}

export const CATEGORY_META: Record<string, CategoryMeta> = {
  processor: {
    slug: "processor",
    label: "Processors",
    shortLabel: "Processor",
    blurb: "Cores, clocks and sockets",
    tagline: "Compare cores, clocks, socket and integrated graphics — then check the rest of your build with RigCheck.",
    icon: Cpu,
  },
  motherboard: {
    slug: "motherboard",
    label: "Motherboards",
    shortLabel: "Motherboard",
    blurb: "ATX, mATX and ITX boards",
    tagline: "Match socket, chipset, memory type and form factor to the rest of your build.",
    icon: CircuitBoard,
  },
  ram: {
    slug: "ram",
    label: "Memory (RAM)",
    shortLabel: "RAM",
    blurb: "DDR4 and DDR5 kits",
    tagline: "Filter by generation, capacity, speed and latency to fit your board.",
    icon: MemoryStick,
  },
  "graphics-card": {
    slug: "graphics-card",
    label: "Graphics Cards",
    shortLabel: "Graphics Card",
    blurb: "Gaming and creator GPUs",
    tagline: "Compare chipsets, VRAM, length and recommended PSU — then let RigCheck prove clearance and power.",
    icon: Gpu,
  },
  storage: {
    slug: "storage",
    label: "Storage",
    shortLabel: "Storage",
    blurb: "NVMe, SATA SSDs and HDDs",
    tagline: "NVMe and SATA SSDs plus hard drives, filtered by capacity and interface.",
    icon: HardDrive,
  },
  psu: {
    slug: "psu",
    label: "Power Supplies",
    shortLabel: "Power Supply",
    blurb: "Wattage, efficiency, cabling",
    tagline: "Match wattage, efficiency and cabling to the parts in your build.",
    icon: PlugZap,
  },
  case: {
    slug: "case",
    label: "Cases",
    shortLabel: "Case",
    blurb: "Airflow and clearance",
    tagline: "Check GPU length, cooler height, radiator support and form factor before you order.",
    icon: Box,
  },
  cooler: {
    slug: "cooler",
    label: "CPU Coolers",
    shortLabel: "CPU Cooler",
    blurb: "Air and liquid cooling",
    tagline: "Find a cooler that fits your socket, case height and thermal budget.",
    icon: Fan,
  },
  laptop: {
    slug: "laptop",
    label: "Laptops",
    shortLabel: "Laptop",
    blurb: "Everyday, business, gaming",
    tagline: "Compare processor, memory, storage and display size across everyday and gaming laptops.",
    icon: Laptop,
  },
  monitor: {
    slug: "monitor",
    label: "Monitors",
    shortLabel: "Monitor",
    blurb: "Size, resolution, refresh rate",
    tagline: "Filter by size, resolution, refresh rate and panel type.",
    icon: Monitor,
  },
  keyboard: {
    slug: "keyboard",
    label: "Keyboards",
    shortLabel: "Keyboard",
    blurb: "Mechanical, membrane, combos",
    tagline: "Mechanical, membrane, wireless and combo keyboards for work and play.",
    icon: Keyboard,
  },
  mouse: {
    slug: "mouse",
    label: "Mice",
    shortLabel: "Mouse",
    blurb: "Wired and wireless",
    tagline: "Wired and wireless mice — filter by brand and budget.",
    icon: Mouse,
  },
  headset: {
    slug: "headset",
    label: "Headsets",
    shortLabel: "Headset",
    blurb: "Gaming and call audio",
    tagline: "Gaming and call headsets with wired and wireless options.",
    icon: Headphones,
  },
  gamepad: {
    slug: "gamepad",
    label: "Gamepads",
    shortLabel: "Gamepad",
    blurb: "Controllers for PC and console",
    tagline: "Wired and wireless controllers for PC and console.",
    icon: Gamepad2,
  },
  mousepad: {
    slug: "mousepad",
    label: "Mousepads",
    shortLabel: "Mousepad",
    blurb: "Pads and desk mats",
    tagline: "Gaming mousepads and desk mats in multiple sizes.",
    icon: RectangleHorizontal,
  },
  speaker: {
    slug: "speaker",
    label: "Speakers",
    shortLabel: "Speaker",
    blurb: "Desktop and portable audio",
    tagline: "Desktop, portable and party speakers for every setup.",
    icon: Speaker,
  },
  earbuds: {
    slug: "earbuds",
    label: "Earbuds",
    shortLabel: "Earbuds",
    blurb: "True wireless and gaming",
    tagline: "True wireless earbuds and gaming earbuds.",
    icon: Ear,
  },
  microphone: {
    slug: "microphone",
    label: "Microphones",
    shortLabel: "Microphone",
    blurb: "Streaming and calls",
    tagline: "USB and XLR microphones for streaming, calls and recording.",
    icon: Mic,
  },
  smartwatch: {
    slug: "smartwatch",
    label: "Smartwatches",
    shortLabel: "Smartwatch",
    blurb: "Watches and fitness bands",
    tagline: "Smartwatches and fitness bands for daily tracking.",
    icon: Watch,
  },
  iem: {
    slug: "iem",
    label: "In-ear Monitors",
    shortLabel: "IEM",
    blurb: "Detailed in-ear sound",
    tagline: "In-ear monitors tuned for gaming, music and detail.",
    icon: AudioLines,
  },
};

export const CATEGORY_ORDER = [
  "processor",
  "motherboard",
  "ram",
  "graphics-card",
  "storage",
  "psu",
  "case",
  "cooler",
  "laptop",
  "monitor",
  "keyboard",
  "mouse",
  "headset",
  "speaker",
  "earbuds",
  "gamepad",
  "microphone",
  "mousepad",
  "smartwatch",
  "iem",
] as const;

export function categoryMeta(slug: string, fallbackName?: string): CategoryMeta {
  const known = CATEGORY_META[slug];
  if (known) return known;
  const label = fallbackName ?? slug.replaceAll("-", " ");
  return {
    slug,
    label,
    shortLabel: label,
    blurb: "Shop the department",
    tagline: `Browse ${label} in the RigBd catalog.`,
    icon: Package,
  };
}

export interface NavGroup {
  id: string;
  label: string;
  heading: string;
  blurb: string;
  slugs: string[];
  featured: { title: string; copy: string; href: string; cta: string };
  shortcuts: Array<{ label: string; href: string }>;
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "pc-parts",
    label: "PC Parts",
    heading: "PC Parts",
    blurb: "Everything inside the case — matched by RigCheck.",
    slugs: ["processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"],
    featured: {
      title: "Build it once. Build it right.",
      copy: "Describe your budget in Bangla or English — RigCheck proves every socket, watt and millimetre.",
      href: "/build-advisor",
      cta: "Open Build Advisor",
    },
    shortcuts: [
      { label: "Top-rated parts", href: "/catalog?sort=rating" },
      { label: "Under ৳10,000", href: "/catalog?maxPrice=10000&sort=price-asc" },
      { label: "On offer", href: "/catalog?deal=1&sort=discount" },
    ],
  },
  {
    id: "laptops-monitors",
    label: "Laptops & Monitors",
    heading: "Laptops & Monitors",
    blurb: "Complete machines and displays for work, study and play.",
    slugs: ["laptop", "monitor"],
    featured: {
      title: "Top-rated laptops",
      copy: "Compare processor, memory, storage and display size before you buy.",
      href: "/catalog?category=laptop&sort=rating",
      cta: "Shop laptops",
    },
    shortcuts: [
      { label: "Newest laptops", href: "/catalog?category=laptop&sort=newest" },
      { label: "Top-rated monitors", href: "/catalog?category=monitor&sort=rating" },
      { label: "Monitors in stock", href: "/catalog?category=monitor&inStock=1" },
    ],
  },
  {
    id: "gaming-gear",
    label: "Gaming Gear",
    heading: "Gaming Gear",
    blurb: "Keyboards, mice, headsets and controllers for long sessions.",
    slugs: ["keyboard", "mouse", "headset", "gamepad", "mousepad"],
    featured: {
      title: "Gear that holds up",
      copy: "Keyboards, mice and headsets for competitive and everyday play.",
      href: "/catalog?category=keyboard&sort=rating",
      cta: "Shop gaming gear",
    },
    shortcuts: [
      { label: "Top-rated keyboards", href: "/catalog?category=keyboard&sort=rating" },
      { label: "Newest mice", href: "/catalog?category=mouse&sort=newest" },
      { label: "Headsets in stock", href: "/catalog?category=headset&inStock=1" },
    ],
  },
  {
    id: "audio-wearables",
    label: "Audio & Wearables",
    heading: "Audio & Wearables",
    blurb: "Speakers, earbuds, microphones and smartwatches.",
    slugs: ["speaker", "earbuds", "microphone", "smartwatch", "iem"],
    featured: {
      title: "Sound and smart wear",
      copy: "Speakers, earbuds, in-ear monitors, microphones and smartwatches.",
      href: "/catalog?category=earbuds&sort=rating",
      cta: "Shop audio",
    },
    shortcuts: [
      { label: "Top-rated earbuds", href: "/catalog?category=earbuds&sort=rating" },
      { label: "Newest speakers", href: "/catalog?category=speaker&sort=newest" },
      { label: "Smartwatches in stock", href: "/catalog?category=smartwatch&inStock=1" },
    ],
  },
];

export interface NavCategory {
  slug: string;
  label: string;
  blurb: string;
  icon: LucideIcon;
}

export interface ResolvedNavGroup extends Omit<NavGroup, "slugs"> {
  categories: NavCategory[];
}

/** Merge API categories with the curated nav groups; unknown slugs land in an extra group. */
export function buildNavGroups(apiCategories: Array<{ slug: string; name: string }> = []): {
  groups: ResolvedNavGroup[];
  all: NavCategory[];
} {
  const available = new Set(apiCategories.map((c) => c.slug));
  const known = new Set<string>();
  const resolve = (slug: string): NavCategory => {
    const meta = categoryMeta(slug, apiCategories.find((c) => c.slug === slug)?.name);
    return { slug: meta.slug, label: meta.label, blurb: meta.blurb, icon: meta.icon };
  };

  const groups: ResolvedNavGroup[] = NAV_GROUPS.map((g) => {
    const slugs = g.slugs.filter((slug) => available.size === 0 || available.has(slug));
    slugs.forEach((s) => known.add(s));
    return { ...g, categories: slugs.map(resolve) };
  }).filter((g) => g.categories.length > 0);

  const leftovers = apiCategories.filter((c) => !known.has(c.slug) && !CATEGORY_META[c.slug]);
  if (leftovers.length > 0) {
    groups.push({
      id: "more",
      label: "More Departments",
      heading: "More Departments",
      blurb: "More from the RigBd catalog.",
      categories: leftovers.map((c) => resolve(c.slug)),
      featured: {
        title: "Browse the full catalog",
        copy: "Every department, filterable by brand, price and rating.",
        href: "/catalog",
        cta: "Shop all products",
      },
      shortcuts: [{ label: "All products", href: "/catalog" }],
    });
  }

  const all = CATEGORY_ORDER.map((slug) => resolve(slug));
  return { groups, all };
}
