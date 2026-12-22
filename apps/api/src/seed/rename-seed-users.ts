import { getDb } from "../db";

/** One-off: give seeded accounts natural display names (emails unchanged). */
const NAMES: Array<[string, string]> = [
  ["customer@rigbd.demo", "Arif Hossain"],
  ["seller1@rigbd.demo", "Rezaul Karim"],
  ["seller2@rigbd.demo", "Nadia Islam"],
  ["seller3@rigbd.demo", "Sabbir Rahman"],
  ["seller4@rigbd.demo", "Fahim Chowdhury"],
];

async function main(): Promise<void> {
  const sql = getDb();
  for (const [email, name] of NAMES) {
    await sql`update users set name = ${name} where email = ${email}`;
  }
  console.log("renamed:", NAMES.length);
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
