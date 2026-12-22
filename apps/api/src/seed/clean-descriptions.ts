import { getDb } from "../db";

/**
 * Strips draft-generation boilerplate from seeded product descriptions:
 *   "Demo listing draft (team to edit): <name> ... Demo price and stock are illustrative; verify current specs before purchase."
 * Run: pnpm --filter @rigbd/api exec tsx src/seed/clean-descriptions.ts
 */
async function main(): Promise<void> {
  const sql = getDb();
  const rows = await sql`
    update products
    set description = trim(
      regexp_replace(
        regexp_replace(description, '^Demo listing draft \\(team to edit\\): ', ''),
        ' Demo price and stock are illustrative; verify current specs before purchase\\.?$', ''
      )
    )
    where description like 'Demo listing draft%'
    returning id`;
  console.log("descriptions cleaned:", rows.length);
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
