import { readFileSync } from "fs";
import { resolve } from "path";

import { getDb } from "../db";

/**
 * Applies research/raw/price_fix_log.json to the database:
 * - deactivates SKUs dropped from the seed catalog (parse-artifact prices)
 * - updates the repaired Netac RAM price
 * Run: pnpm --filter @rigbd/api exec tsx src/seed/apply-price-fix.ts
 */
async function main(): Promise<void> {
  const sql = getDb();
  const log = JSON.parse(
    readFileSync(resolve(__dirname, "../../../../research/raw/price_fix_log.json"), "utf8"),
  ) as { fixed: string[]; removed: string[] };

  for (const name of log.removed) {
    const rows = await sql`update products set is_active = false where name = ${name} returning id`;
    console.log(`deactivated (${rows.length}): ${name}`);
  }
  const [netac] = await sql`
    update products set price = 15200 where name ilike 'Netac Shadow III 16GB DDR4%' returning id, price`;
  console.log("netac updated:", netac ? netac.price : "not found");
  const [{ total }] = await sql`select count(*)::int as total from products where is_active = true`;
  console.log("active products:", total);
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
