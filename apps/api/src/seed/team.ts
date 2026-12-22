/**
 * Seed internal RigBd team demo accounts (single-vendor roles).
 * Run: pnpm --filter @rigbd/api seed:team
 * Idempotent — re-running restores the demo passwords and roles.
 */
import "../env";

import bcrypt from "bcryptjs";

import { getDb } from "../db";

const TEAM = [
  { name: "Nusrat Jahan", email: "manager@rigbd.demo", password: "Manager@1234", role: "manager" },
  { name: "Tanvir Hasan", email: "staff@rigbd.demo", password: "Staff@1234", role: "staff" },
] as const;

async function main(): Promise<void> {
  const sql = getDb();
  for (const member of TEAM) {
    const passwordHash = await bcrypt.hash(member.password, 12);
    await sql`
      insert into users (name, email, password_hash, role, is_active)
      values (${member.name}, ${member.email}, ${passwordHash}, ${member.role}, true)
      on conflict (email) do update set
        name = excluded.name,
        password_hash = excluded.password_hash,
        role = excluded.role,
        is_active = true`;
    console.log(`team account ready: ${member.email} (${member.role})`);
  }
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
