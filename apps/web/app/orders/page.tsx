"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { apiClient, getSession, statusBadgeClass, type OrderView } from "@/lib/api";
import { formatBDT } from "@/lib/format";

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const user = await getSession();
      if (cancelled) return;
      if (!user) {
        setOrders([]);
        setError("Sign in to view your orders.");
        return;
      }
      const data = await apiClient<{ orders: OrderView[] }>("/api/v1/orders");
      if (!cancelled) setOrders(data.orders);
    })().catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Could not load orders");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-4xl tracking-tight sm:text-5xl">My orders</h1>
      {error ? (
        <p className="mt-6 text-muted-foreground">
          {error}{" "}
          <Link href="/login" className="underline">Sign in</Link>
        </p>
      ) : orders === null ? (
        <p className="mt-6 text-muted-foreground">Loading orders…</p>
      ) : orders.length === 0 ? (
        <p className="mt-6 text-muted-foreground">
          No orders yet. <Link href="/catalog" className="underline">Start shopping</Link>
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-3">
          {orders.map((o) => (
            <Link key={o.id} href={`/orders/${o.id}`} className="rounded-[var(--radius)] border p-4 hover:shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{o.order_number}</span>
                <span className={statusBadgeClass(o.payment_status)}>{o.payment_status}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {new Date(o.created_at).toLocaleString()} · {o.sub_orders.reduce((n, s) => n + s.items.length, 0)} item
                {o.sub_orders.reduce((n, s) => n + s.items.length, 0) === 1 ? "" : "s"} ·{" "}
                {[...new Set(o.sub_orders.map((s) => s.status))].join(", ")}
              </p>
              <p className="mt-1 font-bold">{formatBDT(o.total)}</p>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
