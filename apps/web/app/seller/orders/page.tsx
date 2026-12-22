"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { apiClient, statusBadgeClass, type SellerOrderView } from "@/lib/api";
import { formatBDT } from "@/lib/format";

const STATUSES = ["placed", "confirmed", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"];

function SellerOrderCard({ sub, onUpdated }: { sub: SellerOrderView; onUpdated: () => void }) {
  const [status, setStatus] = useState(sub.status);
  const [trackingCode, setTrackingCode] = useState(sub.tracking_code ?? "");
  const [courier, setCourier] = useState(sub.courier ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/api/v1/seller/orders/${sub.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, trackingCode: trackingCode || undefined, courier: courier || undefined }),
      });
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void save();
      }}
      className="rounded-[var(--radius)] border border-foreground/20 bg-card p-4"
      aria-label={`Update order ${sub.order_number}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {sub.order_number} <span className="font-normal text-muted-foreground">· {sub.buyer_email}</span>
        </p>
        <span className={statusBadgeClass(sub.status)}>{sub.status}</span>
      </div>
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        {sub.items.map((i) => (
          <li key={i.id} className="flex justify-between">
            <span>{i.name_snapshot} × {i.quantity}</span>
            <span>{formatBDT(Number(i.price_snapshot) * i.quantity)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 grid gap-2 sm:grid-cols-4">
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-md border bg-background px-2 py-1.5 text-sm">
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <input value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="Courier (e.g. Pathao)" className="rounded-md border bg-background px-2 py-1.5 text-sm" />
        <input value={trackingCode} onChange={(e) => setTrackingCode(e.target.value)} placeholder="Tracking code" className="rounded-md border bg-background px-2 py-1.5 text-sm" />
        <Button type="submit" disabled={busy} size="sm">
          {busy ? "Saving…" : "Update status"}
        </Button>
      </div>
      <div aria-live="polite">{error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}</div>
    </form>
  );
}

export default function SellerOrdersPage() {
  const [subs, setSubs] = useState<SellerOrderView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiClient<{ items: SellerOrderView[] }>("/api/v1/seller/orders");
      setSubs(data.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load seller orders");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiClient<{ items: SellerOrderView[] }>("/api/v1/seller/orders")
      .then((data) => {
        if (!cancelled) setSubs(data.items);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load seller orders");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <p className="label-mono text-primary">[ Seller desk ]</p>
      <h1 className="mt-1 font-display text-4xl tracking-tight sm:text-5xl">SELLER ORDERS</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Confirm, pack, ship and deliver — buyers see status and tracking instantly.
      </p>
      {error ? (
        <p className="mt-6 text-muted-foreground">{error}</p>
      ) : subs === null ? (
        <p className="mt-6 text-muted-foreground">Loading…</p>
      ) : subs.length === 0 ? (
        <p className="mt-6 text-muted-foreground">No orders for your shop yet.</p>
      ) : (
        <div className="mt-6 flex flex-col gap-4">
          {subs.map((s) => (
            <SellerOrderCard key={s.id} sub={s} onUpdated={() => void load()} />
          ))}
        </div>
      )}
    </main>
  );
}
