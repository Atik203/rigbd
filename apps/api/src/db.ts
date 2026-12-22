import postgres from "postgres";

import { env } from "./env";

let client: ReturnType<typeof postgres> | null = null;

export function getDb(): ReturnType<typeof postgres> {
  if (!client) {
    if (!env.databaseUrl) throw new Error("DATABASE_URL is not set (see .env.example)");
    const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(env.databaseUrl);
    client = postgres(env.databaseUrl, {
      max: 5,
      idle_timeout: 20,
      // Supabase's transaction pooler (PgBouncer) does not support prepared statements.
      prepare: false,
      // Hosted Postgres (Supabase pooler) requires TLS; local dev does not.
      ssl: isLocal ? undefined : "require",
    });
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
