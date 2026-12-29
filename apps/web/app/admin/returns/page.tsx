"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, PackageCheck, Undo2, X } from "lucide-react";
import { toast } from "sonner";

import { AdminEmpty, AdminError, AdminLoading, AdminPageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { apiClient, type ReturnStatus } from "@/lib/api";
import { formatBDT } from "@/lib/format";
import { formatDhakaDateTime } from "@/lib/offers";
import { cn } from "@/lib/utils";

interface AdminReturn {
  id: string;
  order_id: string;
  order_item_id: string;
  quantity: number;
  reason: string;
  status: ReturnStatus;
  staff_note: string | null;
  refund_amount: string | null;
  created_at: string;
  resolved_at: string | null;
  order_number: string;
  order_total: string;
  order_payment_status: string;
  order_payment_provider: string | null;
  buyer_name: string;
  buyer_email: string;
  item_name: string;
  item_price: string;
  item_quantity: number;
}

type Tab = "open" | "refunded" | "closed" | "all";

const OPEN_STATUSES: ReturnStatus[] = ["requested", "approved", "received"];
const TAB_STATUSES: Record<Tab, ReturnStatus[] | null> = {
  open: OPEN_STATUSES,
  refunded: ["refunded"],
  closed: ["rejected", "cancelled"],
  all: null,
};

const STATUS_META: Record<ReturnStatus, { label: string; className: string }> = {
  requested: { label: "Requested", className: "border-warning/50 bg-warning/10 text-foreground" },
  approved: { label: "Approved", className: "border-primary/40 bg-primary/10 text-primary-ink" },
  received: { label: "Item received", className: "border-primary/40 bg-primary-soft text-primary-ink" },
  refunded: { label: "Refunded", className: "border-success/50 bg-success/10 text-success" },
  rejected: { label: "Rejected", className: "border-destructive/40 bg-destructive/10 text-destructive" },
  cancelled: { label: "Cancelled", className: "border-border bg-surface-2 text-muted-foreground" },
};

function paymentLabel(r: AdminReturn): string {
  const cod = r.order_payment_provider === "cod";
  if (cod) return r.order_payment_status === "paid" ? "Paid · COD" : "COD (unpaid)";
  if (r.order_payment_status === "paid") return "Paid · card";
  return r.order_payment_status.replace(/_/g, " ");
}

function ReturnCard({ request, onUpdated }: { request: AdminReturn; onUpdated: () => void }) {
  const suggested = Math.round(Number(request.item_price) * request.quantity * 100) / 100;
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState(String(suggested));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const meta = STATUS_META[request.status];
  const canApprove = request.status === "requested";
  const canReject = request.status === "requested" || request.status === "approved";
  const canReceive = request.status === "approved";
  const canRefund = request.status === "approved" || request.status === "received";

  async function act(action: "approve" | "reject" | "receive" | "refund", withAmount = false) {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      const body: Record<string, unknown> = { action };
      if (note.trim()) body.note = note.trim();
      if (withAmount) {
        const n = Number(amount);
        if (!Number.isFinite(n) || n <= 0) {
          setError("Enter a refund amount greater than zero.");
          setBusy(null);
          return;
        }
        body.amount = Math.round(n * 100) / 100;
      }
      await apiClient(`/api/v1/admin/returns/${request.id}`, { method: "PATCH", body: JSON.stringify(body) });
      const done =
        action === "refund"
          ? "Refund issued and recorded in the refund ledger."
          : action === "approve"
            ? "Return approved."
            : action === "reject"
              ? "Return rejected."
              : "Marked as received.";
      toast.success("Return updated", { description: done });
      onUpdated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not update the return request";
      setError(msg);
      toast.error("Could not update return", { description: msg });
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="rounded-[var(--radius-panel)] border border-border bg-surface-1 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            <Link href={`/orders/${request.order_id}`} target="_blank" prefetch={false} className="hover:underline">
              Order {request.order_number}
            </Link>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {request.buyer_name} · {request.buyer_email} · Requested {formatDhakaDateTime(request.created_at)}
          </p>
        </div>
        <span className={cn("inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold", meta.className)}>
          {meta.label}
        </span>
      </div>

      <div className="mt-3 grid gap-2 rounded-[var(--radius-card)] border border-border bg-background/50 p-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <p className="font-medium leading-snug">
            {request.item_name} × {request.quantity}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatBDT(Number(request.item_price))} each · ordered quantity {request.item_quantity}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="tabular font-mono text-sm font-bold">{formatBDT(Number(request.order_total))}</p>
          <p className="text-xs text-muted-foreground">{paymentLabel(request)}</p>
        </div>
      </div>

      <p className="mt-3 rounded-[var(--radius-control)] border border-border bg-surface-2/60 px-3 py-2 text-xs leading-relaxed text-foreground">
        <span className="font-semibold text-muted-foreground">Customer reason: </span>
        {request.reason}
      </p>

      {request.staff_note ? (
        <p className="mt-2 text-xs text-muted-foreground">
          <span className="font-semibold">Staff note: </span>
          {request.staff_note}
        </p>
      ) : null}
      {request.refund_amount ? (
        <p className="mt-2 text-xs font-semibold text-success">Refunded {formatBDT(Number(request.refund_amount))}</p>
      ) : null}

      {canApprove || canReject || canReceive || canRefund ? (
        <div className="mt-4 flex flex-col gap-2.5 border-t border-border pt-3.5">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px]">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              Staff note (optional, shown to the customer)
              <input
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 500))}
                placeholder="e.g. Approved — bring the item in original packaging"
                className="field h-9 text-sm font-normal text-foreground"
              />
            </label>
            {canRefund ? (
              <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                Refund amount (৳)
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                  inputMode="decimal"
                  className="field h-9 text-sm font-normal text-foreground"
                />
              </label>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canApprove ? (
              <Button type="button" size="sm" onClick={() => void act("approve")} disabled={busy !== null}>
                <Check aria-hidden="true" /> {busy === "approve" ? "Approving…" : "Approve"}
              </Button>
            ) : null}
            {canReceive ? (
              <Button type="button" size="sm" variant="outline" onClick={() => void act("receive")} disabled={busy !== null}>
                <PackageCheck aria-hidden="true" /> {busy === "receive" ? "Saving…" : "Mark received"}
              </Button>
            ) : null}
            {canRefund ? (
              <Button type="button" size="sm" onClick={() => void act("refund", true)} disabled={busy !== null}>
                <Undo2 aria-hidden="true" /> {busy === "refund" ? "Refunding…" : `Refund ${formatBDT(Number(amount) || 0)}`}
              </Button>
            ) : null}
            {canReject ? (
              <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => void act("reject")} disabled={busy !== null}>
                <X aria-hidden="true" /> {busy === "reject" ? "Rejecting…" : "Reject"}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div aria-live="polite">
        {error ? (
          <p role="alert" className="mt-2 text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </article>
  );
}

export default function AdminReturnsPage() {
  const [items, setItems] = useState<AdminReturn[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<Tab>("open");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const data = await apiClient<{ items: AdminReturn[] }>("/api/v1/admin/returns");
        if (!cancelled) {
          setItems(data.items ?? []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load return requests");
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const counts = useMemo(() => {
    const list = items ?? [];
    return {
      open: list.filter((r) => OPEN_STATUSES.includes(r.status)).length,
      refunded: list.filter((r) => r.status === "refunded").length,
      closed: list.filter((r) => r.status === "rejected" || r.status === "cancelled").length,
      all: list.length,
    };
  }, [items]);

  const visible = useMemo(() => {
    const allowed = TAB_STATUSES[tab];
    return (items ?? []).filter((r) => !allowed || allowed.includes(r.status));
  }, [items, tab]);

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "open", label: `Open (${counts.open})` },
    { id: "refunded", label: `Refunded (${counts.refunded})` },
    { id: "closed", label: `Rejected / cancelled (${counts.closed})` },
    { id: "all", label: `All (${counts.all})` },
  ];
  const loading = items === null && !error;

  return (
    <>
      <AdminPageHeader
        title="Returns & refunds"
        description="Review customer return requests for delivered items, approve or reject them, mark items received and issue full or partial refunds. Card refunds go back through Stripe; Cash on Delivery refunds are recorded as manual refunds in the same ledger."
      />

      <div className="mb-4 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter return requests">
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

      {error ? (
        <AdminError
          message={error}
          onRetry={() => {
            setError(null);
            setItems(null);
            setReloadKey((k) => k + 1);
          }}
        />
      ) : loading ? (
        <AdminLoading label="Loading return requests…" />
      ) : visible.length === 0 ? (
        <AdminEmpty
          title={tab === "open" ? "No open return requests" : "No return requests here"}
          description="Customers can request a return from a delivered order. Requests appear in this queue for review."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((r) => (
            <ReturnCard key={r.id} request={r} onUpdated={reload} />
          ))}
        </div>
      )}
    </>
  );
}
