import postgres from "postgres";

import { env } from "./env";

let client: ReturnType<typeof postgres> | null = null;

export function getDb(): ReturnType<typeof postgres> {
  if (!client) {
    if (!env.databaseUrl) throw new Error("DATABASE_URL is not set (see .env.example)");
    client = postgres(env.databaseUrl, { max: 5, idle_timeout: 20 });
  }
  return client;
}

export async function pingDb(): Promise<boolean> {
  try {
    const sql = getDb();
    await sql`select 1 as ok`;
    return true;
  } catch {
    return false;
  }
}
