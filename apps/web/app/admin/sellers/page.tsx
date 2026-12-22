"use client";

import { useEffect, useState } from "react";

import { AdminEmpty, AdminError, AdminLoading, AdminPageHeader, AdminPanel, StatusPill } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import type { AdminSeller } from "@/lib/admin-types";
import { formatDhakaDateTime } from "@/lib/offers";

function toneFor(status: AdminSeller["status"]): "success" | "warning" | "danger" {
  if (status === "approved") return "success";
  if (status === "suspended") return "danger";
  return "warning";
}

export default function AdminSellersPage() {
  const [items, setItems] = useState<AdminSeller[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const data = await apiClient<{ items: AdminSeller[] }>("/api/v1/admin/sellers");
        if (!cancelled) {
          setItems(data.items ?? []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load sellers");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [reloadKey]);

  async function setStatus(seller: AdminSeller, status: AdminSeller["status"]) {
    setBusyId(seller.id);
    setError(null);
    try {
      const data = await apiClient<{ seller: Partial<AdminSeller> }>(`/api/v1/admin/sellers/${seller.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setItems((list) =>
        list.map((s) => (s.id === seller.id ? { ...s, ...data.seller, status: data.seller.status ?? status } : s)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update seller");
    } finally {
      setBusyId(null);
    }
  }

  const pending = items.filter((s) => s.status === "pending").length;

  return (
    <>
      <AdminPageHeader
        title="Sellers"
        description="Approve shop applications so sellers can list products and manage orders. Suspending a shop removes the seller role from its owner."
      />

      {error ? (
        <div className="mb-4">
          <AdminError message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} />
        </div>
      ) : null}
      {loading ? <AdminLoading label="Loading sellers…" /> : null}

      {!loading && items.length === 0 && !error ? (
        <AdminEmpty title="No seller applications" description="Shop applications submitted from the Sell on RigBd page will appear here." />
      ) : null}

      {items.length > 0 ? (
        <>
          {pending > 0 ? (
            <p className="mb-3 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{pending}</span> application{pending === 1 ? "" : "s"} waiting for review.
            </p>
          ) : null}
          <AdminPanel className="divide-y divide-border">
            {items.map((seller) => {
              const busy = busyId === seller.id;
              return (
                <div key={seller.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold">{seller.shop_name}</h2>
                      <StatusPill tone={toneFor(seller.status)}>{seller.status}</StatusPill>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {seller.user_name} · {seller.user_email}
                      {seller.location ? ` · ${seller.location}` : ""}
                      {seller.phone ? ` · ${seller.phone}` : ""}
                    </p>
                    {seller.description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{seller.description}</p> : null}
                    <p className="mt-1.5 text-[11px] text-muted-foreground">Applied {formatDhakaDateTime(seller.created_at)}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {seller.status !== "approved" ? (
                      <Button type="button" size="sm" disabled={busy} onClick={() => setStatus(seller, "approved")}>
                        {seller.status === "suspended" ? "Reinstate shop" : "Approve shop"}
                      </Button>
                    ) : null}
                    {seller.status !== "suspended" ? (
                      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setStatus(seller, "suspended")}>
                        {seller.status === "pending" ? "Decline" : "Suspend"}
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </AdminPanel>
        </>
      ) : null}
    </>
  );
}
