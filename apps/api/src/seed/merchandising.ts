import { getDb } from "../db";

type Db = ReturnType<typeof getDb>;

/**
 * Merchandising seed: production category copy, launch banners and a set of
 * real launch offers (price lowered from the original catalog price, with the
 * original kept as compare_at_price). Safe to re-run: banners are inserted
 * only when the table is empty, offers only while no product has a compare-at
 * price, and category copy is updated in place.
 */

const CATEGORY_COPY: Record<string, string> = {
  processor: "Desktop processors from AMD and Intel — check socket, cores and integrated graphics before you buy.",
  motherboard: "ATX, micro-ATX and ITX boards for AM4, AM5 and LGA1700 builds.",
  ram: "DDR4 and DDR5 memory kits — filter by capacity, speed and latency.",
  "graphics-card": "Gaming and creator graphics cards from NVIDIA, AMD and Intel.",
  storage: "NVMe and SATA SSDs, hard drives and portable storage.",
  psu: "80 Plus power supplies from 450W to 1200W, modular and non-modular.",
  case: "ATX, mATX and ITX cases with clearance ratings for your GPU and cooler.",
  cooler: "Air and liquid CPU coolers with socket support for AMD and Intel.",
  laptop: "Everyday, business and gaming laptops with clear configurations.",
  monitor: "Gaming and office monitors — filter by size, resolution, panel and refresh rate.",
  keyboard: "Mechanical, membrane, wireless and combo keyboards for work and play.",
  mouse: "Wired and wireless mice for gaming and everyday use.",
  headset: "Gaming and call headsets with wired and wireless options.",
  speaker: "Desktop, portable and party speakers for every setup.",
  earbuds: "True wireless earbuds and gaming earbuds.",
  gamepad: "Wired and wireless controllers for PC and console.",
  microphone: "USB and XLR microphones for streaming, calls and recording.",
  mousepad: "Gaming mousepads and desk mats in multiple sizes.",
  smartwatch: "Smartwatches and fitness bands for daily tracking.",
  iem: "In-ear monitors tuned for gaming, music and detail.",
};

const DEFAULT_BANNERS = [
  {
    key: "default-hero-advisor",
    placement: "home_hero",
    badge: "RigCheck inside",
    title: "Build it right the first time.",
    subtitle:
      "Tell us your budget in Bangla or English. RigCheck picks in-stock parts and proves socket, power, clearance and budget before you buy.",
    theme: "board",
    cta_label: "Open Build Advisor",
    cta_href: "/build-advisor",
    secondary_cta_label: "Browse the catalog",
    secondary_cta_href: "/catalog",
    sort_order: 10,
  },
  {
    key: "default-hero-catalog",
    placement: "home_hero",
    badge: "20 departments",
    title: "From the first CPU to the final cable.",
    subtitle:
      "Processors, graphics cards, monitors, laptops and gaming gear — all stocked, sold and shipped by RigBd.",
    theme: "ink",
    cta_label: "Shop all products",
    cta_href: "/catalog",
    secondary_cta_label: "Build with RigCheck",
    secondary_cta_href: "/build-advisor",
    sort_order: 20,
  },
  {
    key: "default-promo-delivery",
    placement: "home_promo",
    badge: "Delivery",
    title: "Cash on Delivery available",
    subtitle: "Inside Dhaka ৳80 · Outside Dhaka ৳130. Pay cash on arrival or securely by card.",
    theme: "copper",
    cta_label: "Browse the catalog",
    cta_href: "/catalog",
    secondary_cta_label: null,
    secondary_cta_href: null,
    sort_order: 10,
  },
  {
    key: "default-promo-gpu",
    placement: "home_promo",
    badge: "Graphics cards",
    title: "A GPU that fits — proven.",
    subtitle: "Compare VRAM, length and power, then let RigCheck prove clearance before you buy.",
    theme: "silkscreen",
    cta_label: "Shop graphics cards",
    cta_href: "/catalog?category=graphics-card",
    secondary_cta_label: null,
    secondary_cta_href: null,
    sort_order: 20,
  },
  {
    key: "default-top-strip",
    placement: "top_strip",
    badge: null,
    title: "Inside Dhaka ৳80 · Outside Dhaka ৳130 · Cash on Delivery",
    subtitle: null,
    theme: "board",
    cta_label: "Build a PC",
    cta_href: "/build-advisor",
    secondary_cta_label: null,
    secondary_cta_href: null,
    sort_order: 10,
  },
];

// Launch offers: sale price = round(original * (1 - pct/100)); the original
// catalog price becomes compare_at_price. Ends are staggered over ~2-3 weeks.
const LAUNCH_OFFERS: Array<{ slug: string; pct: number; days: number }> = [
  { slug: "amd-ryzen-5-5600x-processor-1vfmcg", pct: 8, days: 14 },
  { slug: "msi-geforce-rtx-3060-ventus-2x-oc-12gb-gddr6-graphics-card-34ue3a", pct: 10, days: 10 },
  { slug: "asus-prime-b760m-f-wifi-matx-motherboard-tluvlj", pct: 7, days: 18 },
  { slug: "silicon-power-xpower-pulse-16gb-ddr4-3200mhz-desktop-ram-8xi0i8", pct: 12, days: 12 },
  { slug: "xiaomi-g-pro-27i-p27qba-rgpgl-27-qhd-180hz-mini-led-gaming-monitor-j0k6pu", pct: 9, days: 16 },
  { slug: "acer-aspire-3-a325-53-i5-core-i5-13th-gen-8gb-ram-156-fhd-laptop-bcraer", pct: 6, days: 20 },
  { slug: "xinmeng-m75-tri-mode-wireless-gasket-rgb-mechanical-keyboard-fy96d7", pct: 15, days: 8 },
  { slug: "eweadn-h5-pro-lightweight-tri-mode-gaming-mouse-mdmrs6", pct: 15, days: 9 },
  { slug: "rapoo-vh650-virtual-71-channel-rgb-gaming-headset-g7and2", pct: 12, days: 11 },
  { slug: "corsair-cx-m-series-cx750m-750w-80-plus-bronze-semi-modular-atx-power-supply-btqx9w", pct: 10, days: 15 },
  { slug: "oscoo-on901-m2-2280-nvme-pcie-gen3x4-ssd-771bbo", pct: 9, days: 13 },
  { slug: "arctic-freezer-36-argb-white-air-cpu-cooler-2adwi9", pct: 10, days: 17 },
];

export async function seedMerchandising(sql: Db): Promise<void> {
  // 1. Category copy (replace earlier seed placeholder copy).
  for (const [slug, description] of Object.entries(CATEGORY_COPY)) {
    await sql`update categories set description = ${description} where slug = ${slug}`;
  }

  // 2. Launch banners — only when the storefront has none yet.
  const [{ count: bannerCount }] = await sql`select count(*)::int as count from banners`;
  if (bannerCount === 0) {
    for (const b of DEFAULT_BANNERS) {
      await sql`
        insert into banners (key, placement, badge, title, subtitle, theme, cta_label, cta_href,
          secondary_cta_label, secondary_cta_href, sort_order, is_active)
        values (${b.key}, ${b.placement}, ${b.badge}, ${b.title}, ${b.subtitle}, ${b.theme},
          ${b.cta_label}, ${b.cta_href}, ${b.secondary_cta_label}, ${b.secondary_cta_href}, ${b.sort_order}, true)
        on conflict (key) do nothing`;
    }
    console.log(`banners seeded: ${DEFAULT_BANNERS.length}`);
  } else {
    console.log(`banners already present (${bannerCount}) — skipped`);
  }

  // 3. Launch offers — only while no product has compare_at_price set.
  const [{ count: offerCount }] = await sql`
    select count(*)::int as count from products where compare_at_price is not null`;
  if (offerCount === 0) {
    let applied = 0;
    for (const o of LAUNCH_OFFERS) {
      const [product] = await sql`select id, price from products where slug = ${o.slug}`;
      if (!product) {
        console.warn(`offer skipped (product not found): ${o.slug}`);
        continue;
      }
      const original = Number(product.price);
      const sale = Math.max(1, Math.round((original * (100 - o.pct)) / 100));
      await sql`
        update products
        set price = ${sale}, compare_at_price = ${original},
            deal_ends_at = now() + (${o.days}::int * interval '1 day')
        where id = ${product.id} and compare_at_price is null`;
      applied += 1;
    }
    console.log(`launch offers applied: ${applied}`);
  } else {
    console.log(`offers already present (${offerCount} products) — skipped`);
  }
}

async function main(): Promise<void> {
  const sql = getDb();
  try {
    await seedMerchandising(sql);
    console.log("merchandising seed done");
  } finally {
    await sql.end();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
