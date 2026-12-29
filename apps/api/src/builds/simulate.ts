/**
 * Offline build simulation against the seeded catalog (dev utility).
 * Run: pnpm --filter @rigbd/api exec tsx src/builds/simulate.ts
 */
import type { Intent } from "@rigbd/shared";

import { getDb } from "../db";
import { buildPC } from "./builder";
import type { PartProduct } from "./rigcheck";

const COMP = ["processor", "motherboard", "ram", "graphics-card", "storage", "psu", "case", "cooler"];

function intent(partial: Partial<Intent>): Intent {
  return {
    budgetBdt: 100000, primaryUse: "gaming", target: null, brands: [], avoidBrands: [],
    formFactor: null, color: null, notes: null, confidence: 0.9, missingFields: [],
    ...partial,
  };
}

async function main(): Promise<void> {
  const sql = getDb();
  const rows = await sql`
    select p.id, p.name, p.brand, p.price, p.stock, p.specs, c.slug as category
    from products p join categories c on c.id = p.category_id
    where p.is_active = true and p.approval_status = 'approved' and p.stock > 0
      and c.slug in ${sql(COMP)}`;
  const catalog: PartProduct[] = rows.map((r) => ({
    id: String(r.id), name: String(r.name), brand: (r.brand as string) ?? null,
    price: Number(r.price), stock: Number(r.stock), category: String(r.category),
    specs: (r.specs ?? {}) as Record<string, unknown>,
  }));
  console.log("catalog parts:", catalog.length);

  const cases: Array<[string, Intent]> = [
    ["gaming 150k NVIDIA 1440p", intent({ budgetBdt: 150000, primaryUse: "gaming", target: "1440p", brands: ["NVIDIA"] })],
    ["gaming 100k", intent({ budgetBdt: 100000, primaryUse: "gaming" })],
    ["gaming 60k", intent({ budgetBdt: 60000, primaryUse: "gaming" })],
    ["editing 120k", intent({ budgetBdt: 120000, primaryUse: "editing" })],
    ["office 45k", intent({ budgetBdt: 45000, primaryUse: "office" })],
    ["coding 80k", intent({ budgetBdt: 80000, primaryUse: "coding" })],
    ["streaming 180k", intent({ budgetBdt: 180000, primaryUse: "streaming" })],
    ["gaming 250k 4k", intent({ budgetBdt: 250000, primaryUse: "gaming", target: "4k" })],
    ["office 30k", intent({ budgetBdt: 30000, primaryUse: "office" })],
    ["gaming 150k white ITX", intent({ budgetBdt: 150000, primaryUse: "gaming", color: "White", formFactor: "ITX" })],
    ["gaming 5k impossible", intent({ budgetBdt: 5000, primaryUse: "gaming" })],
  ];

  for (const [label, it] of cases) {
    try {
      const r = buildPC(catalog, it);
      console.log(`\n== ${label} → total ৳${r.total.toLocaleString("en-IN")} ${r.warnings.length ? "| WARN: " + r.warnings.join(" / ") : ""}`);
      for (const [cat, p] of Object.entries(r.items)) {
        if (!p || Array.isArray(p)) continue;
        console.log(`   ${cat.padEnd(14)} ৳${String(p.price).padStart(8)}  ${p.name.slice(0, 62)}  [${p.brand ?? ""}]`);
      }
    } catch (e) {
      console.log(`\n== ${label} → FAILED: ${(e as Error).message}`);
    }
  }
  await sql.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
