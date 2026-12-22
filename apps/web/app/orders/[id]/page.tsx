"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ProductImage } from "@/components/product-image";
import { Button } from "@/components/ui/button";
import { apiClient, statusBadgeClass, type OrderView, type SubOrderView } from "@/lib/api";
import { formatBDT } from "@/lib/format";

const STEPS = ["placed", "confirmed", "packed", "shipped", "out_for_delivery", "delivered"];

function Timeline({ sub }: { sub: SubOrderView }) {
  if (sub.status === "cancelled") {
    return <span className={statusBadgeClass("cancelled")}>cancelled</span>;
  }
  const idx = STEPS.indexOf(sub.status);
  return (
    <div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-success transition-[width]"
          style={{ width: `${Math.max(8, ((idx + 1) / STEPS.length) * 100)}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {STEPS.slice(0, idx + 1).join(" → ")}
        {sub.tracking_code ? ` · ${sub.courier ?? "Courier"} ${sub.tracking_code}` : ""}
      </p>
    </div>
  );
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;

    async function load(withSync: boolean) {
      try {
        const data = withSync
          ? await apiClient<{ order: OrderView }>(`/api/v1/orders/${id}/sync-payment`, { method: "POST" })
          : await apiClient<{ order: OrderView }>(`/api/v1/orders/${id}`);
        if (cancelled) return;
        setOrder(data.order);
        setError(null);
        const awaitingStripe =
          data.order.payment_status === "unpaid" && data.order.payment_provider === "stripe";
        if (awaitingStripe && attempts < 20) {
          attempts += 1;
          setSyncing(true);
          // Re-check directly with Stripe for the first few beats, then fall
          // back to polling the order while the webhook catches up.
          timer = window.setTimeout(() => void load(attempts <= 2), attempts <= 2 ? 1500 : 3000);
        } else {
          setSyncing(false);
        }
      } catch (err) {
        if (!cancelled) {
          setSyncing(false);
          setError(err instanceof Error ? err.message : "Could not load order");
        }
      }
    }

    void load(true);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [id]);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      const data = await apiClient<{ order: OrderView }>(`/api/v1/orders/${id}/cancel`, { method: "POST" });
      setOrder(data.order);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancel failed");
    } finally {
      setBusy(false);
    }
  }

  if (error && !order) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
        <p className="text-muted-foreground">{error}</p>
        <Link href="/orders" className="mt-2 inline-block underline">Back to orders</Link>
      </main>
    );
  }

  if (!order) {
    return <main className="mx-auto w-full max-w-3xl px-4 py-16 text-muted-foreground">Loading order…</main>;
  }

  const canCancel = order.sub_orders.every((s) => ["placed", "confirmed"].includes(s.status));
  const address = order.shipping_address as Record<string, unknown>;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <Link href="/orders" className="text-sm underline">← All orders</Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-3xl tracking-tight sm:text-4xl">{order.order_number}</h1>
        <span className={statusBadgeClass(order.payment_status)}>{order.payment_status}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Placed {new Date(order.created_at).toLocaleString()}
        {order.paid_at ? ` · Paid ${new Date(order.paid_at).toLocaleString()}` : ""}
        {order.payment_provider ? ` · via ${order.payment_provider}` : ""}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Deliver to: {String(address.full_name ?? address.fullName ?? "")} · {String(address.phone ?? "")} ·{" "}
        {String(address.street ?? "")}, {String(address.city ?? "")}
        {address.district ? `, ${String(address.district)}` : ""}
      </p>
      {syncing && order.payment_status === "unpaid" && order.payment_provider === "stripe" ? (
        <p role="status" className="mt-3 rounded-[var(--radius)] border border-primary/40 bg-primary/10 px-3 py-2 text-sm">
          Confirming your payment with Stripe… this usually takes a few seconds.
        </p>
      ) : null}

      <div className="mt-6 flex flex-col gap-4">
        {order.sub_orders.map((sub) => (
          <section key={sub.id} className="rounded-[var(--radius)] border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">
                {order.sub_orders.length > 1
                  ? `RigBd shipment ${order.sub_orders.findIndex((s) => s.id === sub.id) + 1}`
                  : "RigBd"}
              </h2>
              <span className={statusBadgeClass(sub.status)}>{sub.status}</span>
            </div>
            <div className="mt-3">
              <Timeline sub={sub} />
            </div>
            <ul className="mt-4 flex flex-col gap-2">
              {sub.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 text-sm">
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[var(--radius)] border border-foreground/15 bg-white">
                    <ProductImage src={item.image_snapshot} alt={item.name_snapshot} sizes="48px" className="object-contain p-0.5" compact />
                  </div>
                  <span className="flex-1">{item.name_snapshot} × {item.quantity}</span>
                  <span className="font-medium">{formatBDT(Number(item.price_snapshot) * item.quantity)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <dl className="mt-6 flex max-w-sm flex-col gap-1 rounded-[var(--radius)] border p-4 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatBDT(order.subtotal)}</dd></div>
        <div className="flex justify-between"><dt>Delivery</dt><dd>{formatBDT(order.delivery_fee)}</dd></div>
        <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>Total</dt><dd>{formatBDT(order.total)}</dd></div>
      </dl>

      {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}
      {canCancel ? (
        <Button variant="outline" className="mt-6 text-destructive" disabled={busy} onClick={cancel}>
          {busy ? "Cancelling…" : "Cancel order"}
        </Button>
      ) : null}
    </main>
  );
}
