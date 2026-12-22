"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Phone, Search } from "lucide-react";

import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminPanel,
  StatusPill,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import type { AdminFulfilment } from "@/lib/admin-types";
import { formatBDT } from "@/lib/format";
import { formatDhakaDateTime } from "@/lib/offers";
import { cn } from "@/lib/utils";

const NEXT: Record<string, string[]> = {
  placed: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped"],
  shipped: ["out_for_delivery"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};

const STATUS_LABEL: Record<string, string> = {
  placed: "Placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

function fulfilmentTone(status: string): "success" | "danger" | "warning" | "copper" | "info" | "neutral" {
  if (status === "delivered") return "success";
  if (status === "cancelled") return "danger";
  if (status === "placed") return "warning";
  if (status === "shipped" || status === "out_for_delivery") return "info";
  return "copper";
}

function paymentTone(status: string): "success" | "danger" | "warning" | "neutral" {
  if (status === "paid") return "success";
  if (status === "failed") return "danger";
  if (status === "unpaid") return "warning";
  return "neutral";
}

function text(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function FulfilmentCard({ sub, onUpdated }: { sub: AdminFulfilment; onUpdated: () => void }) {
  const [status, setStatus] = useState(sub.status);
  const [courier, setCourier] = useState(sub.courier ?? "");
  const [trackingCode, setTrackingCode] = useState(sub.tracking_code ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function isCod(sub: AdminFulfilment): boolean {
    return sub.order_payment_method === "cod" || sub.order_payment_provider === "cod";
  }

  function paymentLabel(sub: AdminFulfilment): string {
    const status = sub.order_payment_status;
    if (sub.status === "cancelled" && status !== "paid") return "No payment taken";
    if (isCod(sub)) {
      if (status === "paid") return "Paid (COD)";
      if (status === "refunded") return "Refunded";
      return "COD · collect on delivery";
    }
    return status;
  }

  const nextOptions = NEXT[sub.status] ?? [];
  const address = sub.shipping_address ?? {};
  const recipient = text(address.full_name ?? address.fullName) || sub.buyer_name;
  const phone = text(address.phone) || sub.buyer_phone || "";
  const street = text(address.street);
  const city = text(address.city);
  const district = text(address.district);
  const postal = text(address.postal_code ?? address.postalCode);

  async function save() {
    if (busy) return;
    if (status === "shipped" && !trackingCode.trim()) {
      setError("Add a tracking code before marking this shipment as shipped.");
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await apiClient(`/api/v1/admin/fulfilment/${sub.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          courier: courier.trim() || null,
          trackingCode: trackingCode.trim() || null,
        }),
      });
      setSaved(true);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update fulfilment");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-[var(--radius-panel)] border border-border bg-surface-1">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-sm font-bold">{sub.order_number}</h2>
            <StatusPill
              tone={
                sub.status === "cancelled" && sub.order_payment_status !== "paid"
                  ? "neutral"
                  : paymentTone(sub.order_payment_status)
              }
            >
              {paymentLabel(sub)}
            </StatusPill>
            <StatusPill tone={fulfilmentTone(sub.status)}>{STATUS_LABEL[sub.status] ?? sub.status}</StatusPill>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {sub.buyer_name} · {sub.buyer_email} · placed {formatDhakaDateTime(sub.order_created_at)}
          </p>
        </div>
        <div className="text-right">
          <p className="price text-lg">{formatBDT(sub.order_total)}</p>
          {isCod(sub) && sub.order_payment_status !== "paid" ? (
            <p className="mt-0.5 text-xs font-semibold text-primary-ink">Collect cash on delivery</p>
          ) : null}
        </div>
      </header>

      <div className="grid gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Items to pick</h3>
          <ul className="mt-2 divide-y divide-border rounded-[var(--radius-card)] border border-border">
            {sub.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium">{item.name_snapshot}</span>
                  <span className="block text-xs text-muted-foreground">Qty {item.quantity}</span>
                </span>
                <span className="price shrink-0 text-sm">{formatBDT(Number(item.price_snapshot) * item.quantity)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 rounded-[var(--radius-card)] border border-border bg-surface-2/50 p-3 text-sm">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <MapPin className="size-3.5" aria-hidden="true" /> Ship to
            </p>
            <p className="mt-1.5 font-semibold">{recipient}</p>
            <p className="text-muted-foreground">
              {[street, city, district, postal].filter(Boolean).join(", ") || "No address on file"}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
              <Phone className="size-3.5" aria-hidden="true" /> {phone || "No phone on file"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {sub.order_delivery_zone === "outside_dhaka" ? "Outside Dhaka" : "Inside Dhaka"} delivery
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="flex h-fit flex-col gap-3 rounded-[var(--radius-card)] border border-border bg-surface-2/40 p-3.5"
          aria-label={`Update fulfilment for order ${sub.order_number}`}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Fulfilment</p>
          {nextOptions.length > 0 ? (
            <>
              <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                Next status
                <select value={status} onChange={(e) => { setStatus(e.target.value); setSaved(false); }} className="field">
                  <option value={sub.status}>Keep as {STATUS_LABEL[sub.status] ?? sub.status}</option>
                  {nextOptions.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s] ?? s}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                  Courier
                  <input value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="Pathao / Steadfast" className="field" />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                  Tracking code
                  <input value={trackingCode} onChange={(e) => setTrackingCode(e.target.value)} placeholder="Required to ship" className="field" />
                </label>
              </div>
              {status === "cancelled" ? (
                <p className="rounded-[var(--radius-control)] bg-warning-soft px-2.5 py-2 text-xs text-warning">
                  Cancelling returns these items to stock. Paid orders may need a refund.
                </p>
              ) : null}
              <Button type="submit" size="sm" disabled={busy || (status === sub.status && courier === (sub.courier ?? "") && trackingCode === (sub.tracking_code ?? ""))}>
                {busy ? "Updating…" : status === "cancelled" ? "Cancel & restock" : "Update fulfilment"}
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {sub.status === "cancelled" ? "This shipment was cancelled." : "Delivered — no further action needed."}
            </p>
          )}
          {sub.courier || sub.tracking_code ? (
            <p className="text-xs text-muted-foreground">
              {sub.courier ? `${sub.courier} · ` : ""}
              {sub.tracking_code ?? "No tracking code"}
            </p>
          ) : null}
          <div aria-live="polite">
            {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}
            {saved ? <p className="text-xs font-medium text-success">Fulfilment updated.</p> : null}
          </div>
        </form>
      </div>
    </article>
  );
}

type Tab = "active" | "all" | "delivered" | "cancelled";

export default function AdminOrdersPage() {
  const [items, setItems] = useState<AdminFulfilment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<Tab>("active");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const data = await apiClient<{ items: AdminFulfilment[] }>("/api/v1/admin/fulfilment");
        if (!cancelled) {
          setItems(data.items ?? []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load fulfilment queue");
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [reloadKey]);

  const counts = useMemo(() => {
    const list = items ?? [];
    return {
      all: list.length,
      active: list.filter((s) => !["delivered", "cancelled"].includes(s.status)).length,
      delivered: list.filter((s) => s.status === "delivered").length,
      cancelled: list.filter((s) => s.status === "cancelled").length,
    };
  }, [items]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (items ?? []).filter((s) => {
      if (tab === "active" && ["delivered", "cancelled"].includes(s.status)) return false;
      if (tab === "delivered" && s.status !== "delivered") return false;
      if (tab === "cancelled" && s.status !== "cancelled") return false;
      if (!term) return true;
      const address = s.shipping_address ?? {};
      return [s.order_number, s.buyer_name, s.buyer_email, s.buyer_phone, text(address.phone)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term));
    });
  }, [items, tab, query]);

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "active", label: `To fulfil (${counts.active})` },
    { id: "all", label: `All (${counts.all})` },
    { id: "delivered", label: `Delivered (${counts.delivered})` },
    { id: "cancelled", label: `Cancelled (${counts.cancelled})` },
  ];

  const loading = items === null && !error;

  return (
    <>
      <AdminPageHeader
        title="Orders & fulfilment"
        description="The RigBd fulfilment queue: confirm, pack, ship and deliver orders. Each order is one RigBd shipment; cancelling returns items to stock."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter fulfilment queue">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex h-9 items-center rounded-[var(--radius-control)] border px-3 text-xs font-semibold transition-colors",
                tab === t.id
                  ? "border-primary bg-primary-soft text-primary-ink"
                  : "border-border bg-surface-1 text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="relative ml-auto w-full sm:w-72">
          <span className="sr-only">Search orders</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Order no, buyer, phone…"
            className="field h-9 w-full pl-9"
          />
        </label>
      </div>

      {error ? (
        <div className="mb-4">
          <AdminError message={error} onRetry={() => { setError(null); setItems(null); setReloadKey((k) => k + 1); }} />
        </div>
      ) : null}
      {loading ? <AdminLoading label="Loading fulfilment queue." /> : null}

      {items && !error && visible.length === 0 ? (
        <AdminEmpty
          title={items.length === 0 ? "No orders yet" : "Nothing in this queue"}
          description={
            items.length === 0
              ? "New orders will appear here as soon as a customer checks out."
              : "Try another tab or clear the search to see more orders."
          }
        />
      ) : null}

      {visible.length > 0 ? (
        <AdminPanel className="flex flex-col gap-3 border-0 bg-transparent p-0">
          {visible.map((sub) => (
            <FulfilmentCard key={`${sub.id}:${sub.status}:${sub.courier ?? ""}:${sub.tracking_code ?? ""}`} sub={sub} onUpdated={() => setReloadKey((k) => k + 1)} />
          ))}
        </AdminPanel>
      ) : null}
    </>
  );
}
