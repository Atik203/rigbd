import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "path";

import { slugify } from "@rigbd/shared";
import bcrypt from "bcryptjs";

import { hashPassword } from "../auth";
import { getDb } from "../db";
import { env } from "../env";
import { assertDemoSeedAllowed } from "./guard";
import { seedMerchandising } from "./merchandising";

/**
 * Demo seed: categories, demo users/sellers, and the curated 1,660-SKU
 * no-gap catalog from research/raw/seed_catalog_v3.json.
 * Idempotent (upserts by natural keys). Demo passwords are reset on re-seed.
 * Images: IMAGE_MODE=reference hotlinks source URLs (demo only);
 * licensed mode leaves images empty until the team assigns licensed files.
 */

type SeedItem = {
  category_target: string;
  name: string;
  brand_guess: string;
  price_bdt: number;
  image_reference_url: string | null;
  description_draft: string;
  rigcheck_specs: Record<string, unknown>;
  seller_slot?: number;
};

const CATEGORY_DEFS: Record<string, { name: string; fields: Record<string, string> }> = {
  processor: { name: "Processor", fields: { socket: "string", cores: "number", threads: "number", base_clock_ghz: "number", boost_clock_ghz: "number", tdp_w: "number", includes_cooler: "boolean", igpu: "string" } },
  motherboard: { name: "Motherboard", fields: { socket: "string", chipset: "string", form_factor: "string", ram_type: "string", max_ram_speed_mhz: "number", m2_slots: "number", sata_ports: "number", wifi: "boolean" } },
  ram: { name: "RAM", fields: { type: "string", capacity_gb: "number", speed_mhz: "number", modules: "number", cas_latency: "number" } },
  "graphics-card": { name: "Graphics Card", fields: { chipset: "string", vram_gb: "number", length_mm: "number", tdp_w: "number", recommended_psu_w: "number" } },
  storage: { name: "Storage", fields: { kind: "string", capacity_gb: "number", interface: "string", form_factor: "string" } },
  psu: { name: "Power Supply", fields: { wattage: "number", efficiency: "string", modular: "boolean", form_factor: "string" } },
  case: { name: "Case", fields: { supported_form_factors: "string[]", max_gpu_length_mm: "number", max_cooler_height_mm: "number", radiator_support: "number[]", psu_form_factor: "string", color: "string" } },
  cooler: { name: "CPU Cooler", fields: { kind: "string", supported_sockets: "string[]", height_mm: "number", radiator_mm: "number", tdp_rating_w: "number" } },
  laptop: { name: "Laptop", fields: { cpu_model: "string", ram_gb: "number", storage_gb: "number", display_inch: "number", gpu_model: "string" } },
  monitor: { name: "Monitor", fields: { size_inch: "number", resolution: "string", refresh_hz: "number", panel_type: "string" } },
  keyboard: { name: "Keyboard", fields: { kind: "string" } },
  mouse: { name: "Mouse", fields: { kind: "string" } },
  headset: { name: "Headset", fields: { kind: "string" } },
  speaker: { name: "Speaker", fields: { kind: "string" } },
  earbuds: { name: "Earbuds", fields: { kind: "string" } },
  gamepad: { name: "Gamepad", fields: { kind: "string" } },
  microphone: { name: "Microphone", fields: { kind: "string" } },
  mousepad: { name: "Mousepad", fields: { kind: "string" } },
  smartwatch: { name: "Smartwatch", fields: { kind: "string" } },
  iem: { name: "IEM", fields: { kind: "string" } },
};

const DEMO_SELLERS = [
  { slot: 0, email: "seller1@rigbd.demo", shopName: "TechCore Components", slug: "techcore-components" },
  { slot: 1, email: "seller2@rigbd.demo", shopName: "RigBd General Tech", slug: "rigbd-general-tech" },
  { slot: 2, email: "seller3@rigbd.demo", shopName: "RigBd Gaming Zone", slug: "rigbd-gaming-zone" },
  { slot: 3, email: "seller4@rigbd.demo", shopName: "RigBd Budget Store", slug: "rigbd-budget-store" },
];

function hashOf(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

async function main(): Promise<void> {
  assertDemoSeedAllowed("seed");
  const sql = getDb();
  const root = resolve(__dirname, "../../../..");
  const catalogPath = resolve(root, "research/raw/seed_catalog_v3.json");
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8")) as { products: SeedItem[] };
  console.log(`seed catalog: ${catalog.products.length} products (IMAGE_MODE=${env.imageMode})`);

  // categories
  const categoryIds = new Map<string, string>();
  for (const [order, [slug, def]] of Object.entries(CATEGORY_DEFS).entries()) {
    const specSchema: Record<string, { type: string }> = {};
    for (const [field, type] of Object.entries(def.fields)) specSchema[field] = { type };
    const [row] = await sql`
      insert into categories (name, slug, description, spec_schema, sort_order)
      values (${def.name}, ${slug}, ${`${def.name} products at RigBd`}, ${sql.json(specSchema as never)}, ${order + 1})
      on conflict (slug) do update set name = excluded.name, spec_schema = excluded.spec_schema, sort_order = excluded.sort_order
      returning id`;
    categoryIds.set(slug, row.id);
  }
  console.log(`categories: ${categoryIds.size}`);

  // Single-vendor: RigBd team roles (customer / staff / manager / admin).
  // Passwords are never hardcoded: they come from DEMO_*_PASSWORD in .env.local
  // (see .env.example placeholders) so a public repo reveals no live credentials.
  function demoPassword(key: string): string {
    const value = process.env[key]?.trim();
    if (!value || value.length < 8) {
      throw new Error(`${key} must be set to at least 8 characters in .env.local (see .env.example)`);
    }
    return value;
  }
  const demoUsers = [
    {
      name: process.env.DEMO_ADMIN_NAME ?? "RigBd Admin",
      email: process.env.DEMO_ADMIN_EMAIL ?? "admin@rigbd.demo",
      password: demoPassword("DEMO_ADMIN_PASSWORD"),
      role: "admin",
      active: true,
    },
    {
      name: process.env.DEMO_MANAGER_NAME ?? "Nusrat Jahan",
      email: process.env.DEMO_MANAGER_EMAIL ?? "manager@rigbd.demo",
      password: demoPassword("DEMO_MANAGER_PASSWORD"),
      role: "manager",
      active: true,
    },
    {
      name: process.env.DEMO_STAFF_NAME ?? "Tanvir Hasan",
      email: process.env.DEMO_STAFF_EMAIL ?? "staff@rigbd.demo",
      password: demoPassword("DEMO_STAFF_PASSWORD"),
      role: "staff",
      active: true,
    },
    {
      name: process.env.DEMO_CUSTOMER_NAME ?? "Arif Hossain",
      email: process.env.DEMO_CUSTOMER_EMAIL ?? "customer@rigbd.demo",
      password: demoPassword("DEMO_CUSTOMER_PASSWORD"),
      role: "customer",
      active: true,
    },
    // Legacy seller accounts remain only as hidden internal inventory groups for product ownership:
    // random unknown passwords and inactive — they cannot be used to sign in.
    ...DEMO_SELLERS.map((s, i) => ({
      name: ["Rezaul Karim", "Nadia Islam", "Sabbir Rahman", "Fahim Chowdhury"][i] ?? `RigBd Operations ${i + 1}`,
      email: s.email,
      password: randomBytes(24).toString("hex"),
      role: "staff",
      active: false,
    })),
  ];
  const userIds = new Map<string, string>();
  for (const u of demoUsers) {
    const passwordHash = await bcrypt.hash(u.password, 12);
    const [row] = await sql`
      insert into users (name, email, password_hash, role, is_active)
      values (${u.name}, ${u.email}, ${passwordHash}, ${u.role}, ${u.active})
      on conflict (email) do update set
        name = excluded.name, password_hash = excluded.password_hash, role = excluded.role, is_active = excluded.is_active
      returning id`;
    userIds.set(u.email, row.id);
  }

  // demo sellers (approved)
  const sellerIds = new Map<number, string>();
  for (const s of DEMO_SELLERS) {
    const [row] = await sql`
      insert into sellers (user_id, shop_name, slug, phone, location, description, status)
      values (${userIds.get(s.email)!}, ${s.shopName}, ${s.slug}, '+8801700000001', 'Dhaka, Bangladesh', 'RigBd internal inventory group.', 'approved')
      on conflict (user_id) do update set shop_name = excluded.shop_name, slug = excluded.slug, status = 'approved'
      returning id`;
    sellerIds.set(s.slot, row.id);
  }
  console.log("demo users + sellers ready");

  // products (batched transactions, upsert by slug)
  const usedSlugs = new Set<string>();
  const rows = catalog.products.map((item) => {
    const base = slugify(item.name) || "product";
    let slug = `${base}-${hashOf(item.name + item.category_target).toString(36).slice(-6)}`;
    let n = 2;
    while (usedSlugs.has(slug)) slug = `${base}-${hashOf(item.name).toString(36).slice(-4)}-${n++}`;
    usedSlugs.add(slug);
    const h = hashOf(slug);
    return {
      sellerId: sellerIds.get(item.seller_slot ?? 0)!,
      categoryId: categoryIds.get(item.category_target)!,
      name: item.name,
      slug,
      brand: item.brand_guess || null,
      description: item.description_draft,
      price: item.price_bdt,
      stock: 10 + (h % 170),
      imageUrls: env.imageMode === "reference" && item.image_reference_url ? [item.image_reference_url] : [],
      specs: item.rigcheck_specs ?? {},
      ratingAvg: Math.min(5, 3.8 + (h % 12) / 10),
      ratingCount: h % 180,
    };
  }).filter((r) => r.sellerId && r.categoryId);

  const BATCH = 100;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await sql.begin(async (tx) => {
      for (const r of batch) {
        await tx`
          insert into products (seller_id, category_id, name, slug, brand, description, price, stock, image_urls, specs, is_active, approval_status, rating_avg, rating_count)
          values (${r.sellerId}, ${r.categoryId}, ${r.name}, ${r.slug}, ${r.brand}, ${r.description}, ${r.price}, ${r.stock},
                  ${r.imageUrls}, ${tx.json(r.specs as never)}, true, 'approved', ${r.ratingAvg}, ${r.ratingCount})
          on conflict (slug) do update set
            seller_id = excluded.seller_id, category_id = excluded.category_id, name = excluded.name,
            brand = excluded.brand, description = excluded.description, price = excluded.price,
            stock = excluded.stock, image_urls = excluded.image_urls, specs = excluded.specs,
            is_active = true, approval_status = 'approved', rating_avg = excluded.rating_avg, rating_count = excluded.rating_count`;
      }
    });
    console.log(`products ${Math.min(i + BATCH, rows.length)}/${rows.length}`);
  }

  const [{ total }] = await sql`select count(*)::int as total from products`;
  await seedMerchandising(sql as unknown as Parameters<typeof seedMerchandising>[0]);
  console.log(`SEED DONE products_in_db=${total}`);
  await sql.end();
}

main().catch(async (err) => {
  console.error(err);
  process.exit(1);
});
