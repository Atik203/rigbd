"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";

import { AdminEmpty, AdminError, AdminLoading, AdminPageHeader, AdminPanel } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api";
import type { AdminOrder } from "@/lib/admin-types";
import { formatDhakaDateTime } from "@/lib/offers";
import { formatBDT } from "@/lib/format";

function paymentTone(status: string): "success" | "danger" | "warning" | "neutral" {
  if (status === "paid") return "success";
  if (status === "failed") return "danger";
  if (status === "unpaid") return "warning";
  return "neutral";
}

export default function AdminOrdersPage() {
  const [items, setItems] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const data = await apiClient<{ items: AdminOrder[] }>("/api/v1/admin/orders");
        if (!cancelled) {
          setItems(data.items ?? []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load orders");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [reloadKey]);

  return (
    <>
      <AdminPageHeader title="Orders" description="The 100 most recent orders across every shop. Open an order to see its items and per-seller fulfilment status." />

      {error ? (
        <div className="mb-4">
          <AdminError message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
        </div>
      ) : null}
      {loading ? <AdminLoading label="Loading orders…" /> : null}

      {!loading && items.length === 0 && !error ? (
        <AdminEmpty title="No orders yet" description="Orders placed by customers will appear here." />
      ) : null}

      {items.length > 0 ? (
        <AdminPanel className="overflow-hidden">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <caption className="sr-only">Recent orders</caption>
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-semibold">Order</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Buyer</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Placed</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Payment</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Total</th>
                  <th scope="col" className="px-4 py-3"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((order) => (
                  <tr key={order.id} className="border-b border-border last:border-0 hover:bg-accent/40">
                    <td className="px-4 py-3 font-mono text-sm font-semibold">
                      <Link href={`/orders/${order.id}`} className="hover:text-primary-ink hover:underline">
                        {order.order_number}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block text-sm font-medium">{order.buyer_name}</span>
                      <span className="block text-xs text-muted-foreground">{order.buyer_email}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{formatDhakaDateTime(order.created_at)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={paymentTone(order.payment_status)} variant="soft" className="capitalize">
                        {order.payment_status}
                      </Badge>
                    </td>
                    <td className="price whitespace-nowrap px-4 py-3 text-right text-base">{formatBDT(order.total)}</td>
                    <td className="px-3 py-3 text-right">
                      <Link href={`/orders/${order.id}`} aria-label={`Open order ${order.order_number}`} className="inline-grid size-8 place-items-center rounded-[var(--radius-control)] text-muted-foreground hover:bg-accent hover:text-foreground">
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AdminPanel>
      ) : null}
    </>
  );
}
