export interface OrderEventInput {
  orderId: string;
  type: string;
  message: string;
  /** "internal" events (staff notes, provider details) are hidden from customer order views. */
  visibility?: "customer" | "internal";
  actorId?: string | null;
  actorRole?: string | null;
  metadata?: Record<string, unknown>;
}

// postgres.js Sql and TransactionSql are both callable tagged-template functions.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Queryable = (strings: TemplateStringsArray, ...values: any[]) => Promise<unknown>;

/**
 * Append a dated event to the order history. Best-effort: an event write must
 * never roll back or fail the order action that triggered it.
 */
export async function recordOrderEvent(db: Queryable, event: OrderEventInput): Promise<void> {
  try {
    const metadata = JSON.stringify(event.metadata ?? {});
    await db`
      insert into order_events (order_id, type, message, visibility, actor_id, actor_role, metadata)
      values (${event.orderId}, ${event.type}, ${event.message}, ${event.visibility ?? "customer"},
              ${event.actorId ?? null}, ${event.actorRole ?? null}, ${metadata}::jsonb)`;
  } catch (err) {
    console.error("recordOrderEvent failed:", (err as Error).message);
  }
}
