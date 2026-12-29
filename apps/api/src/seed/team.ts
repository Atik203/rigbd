/**
 * Seed internal RigBd team demo accounts (single-vendor roles).
 * Run: pnpm --filter @rigbd/api seed:team
 * Idempotent — re-running restores the demo roles and resets passwords to the
 * DEMO_*_PASSWORD values in .env.local (never hardcoded; see .env.example).
 */
import "../env";

import bcrypt from "bcryptjs";

import { getDb } from "../db";
import { assertDemoSeedAllowed } from "./guard";

function demoPassword(key: string): string {
  const value = process.env[key]?.trim();
  if (!value || value.length < 8) {
    throw new Error(`${key} must be set to at least 8 characters in .env.local (see .env.example)`);
  }
  return value;
}

assertDemoSeedAllowed("seed:team");

const TEAM = [
  {
    name: process.env.DEMO_MANAGER_NAME ?? "Nusrat Jahan",
    email: process.env.DEMO_MANAGER_EMAIL ?? "manager@rigbd.demo",
    password: demoPassword("DEMO_MANAGER_PASSWORD"),
    role: "manager",
  },
  {
    name: process.env.DEMO_STAFF_NAME ?? "Tanvir Hasan",
    email: process.env.DEMO_STAFF_EMAIL ?? "staff@rigbd.demo",
    password: demoPassword("DEMO_STAFF_PASSWORD"),
    role: "staff",
  },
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
