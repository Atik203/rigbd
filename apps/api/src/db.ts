import postgres from "postgres";

import { env } from "./env";

type Sql = ReturnType<typeof postgres>;

let client: Sql | null = null;

/**
 * Serialise top-level query execution through a single connection.
 *
 * Supabase's Supavisor transaction pooler (port 6543) hangs when a client
 * pipelines 4+ statements on one connection, and postgres.js pipelines
 * concurrent awaited queries automatically. Our API runs in a single process
 * (locally and in Vercel functions), so concurrent requests are queued here and
 * only one statement is ever in flight per process — no pipelining, no hangs.
 * Transactions (`sql.begin`) hold the queue for their whole callback.
 */
function serializeSql(raw: Sql): Sql {
  let tail: Promise<unknown> = Promise.resolve();

  function serial<T>(fn: () => PromiseLike<T> | T): Promise<T> {
    const run = tail.then(fn, fn);
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run as Promise<T>;
  }

  const wrapQuery = <Q>(query: Q): Q => {
    const q = query as Record<string, (...args: unknown[]) => unknown>;
    for (const method of ["then", "catch", "finally"]) {
      const original = q[method];
      if (typeof original !== "function") continue;
      q[method] = (...args: unknown[]) => serial(() => original.apply(query, args) as PromiseLike<unknown>);
    }
    return query;
  };

  const sql = function (...args: unknown[]) {
    return wrapQuery((raw as unknown as (...a: unknown[]) => unknown)(...args));
  } as unknown as Sql;

  const rawRecord = raw as unknown as Record<string, unknown>;
  const target = sql as unknown as Record<string, unknown>;
  for (const key of ["json", "array", "typed", "types", "end", "close", "reserve", "listen", "notify", "file", "PostgresError"]) {
    const value = rawRecord[key];
    if (value !== undefined) target[key] = typeof value === "function" ? value.bind(raw) : value;
  }
  target.options = raw.options;
  target.unsafe = (...args: unknown[]) =>
    wrapQuery((raw as unknown as { unsafe: (...a: unknown[]) => unknown }).unsafe(...args));
  target.begin = (fn: unknown, opts?: unknown) =>
    serial(() => (raw as unknown as { begin: (f: unknown, o?: unknown) => PromiseLike<unknown> }).begin(fn, opts));

  return sql;
}

export function getDb(): Sql {
  if (!client) {
    if (!env.databaseUrl) throw new Error("DATABASE_URL is not set (see .env.example)");
    const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(env.databaseUrl);
    const raw = postgres(env.databaseUrl, {
      // One connection per API process; the serial queue above guards it.
      max: 1,
      idle_timeout: 20,
      // Supabase's transaction pooler (PgBouncer) does not support prepared statements.
      prepare: false,
      // Hosted Postgres (Supabase pooler) requires TLS; local dev does not.
      ssl: isLocal ? undefined : "require",
    });
    client = serializeSql(raw);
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
