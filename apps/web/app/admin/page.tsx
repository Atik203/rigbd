"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BadgePercent, Image as ImageIcon, PackageCheck, Plus, Receipt, Users } from "lucide-react";

import { AdminError, AdminLoading, AdminPageHeader, AdminPanel } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { apiClient, getSession } from "@/lib/api";
import type { AdminOrder, AdminStats } from "@/lib/admin-types";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";

function formatOrderDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(d);
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Staff accounts work from the fulfilment queue, not the management dashboard.
        const user = await getSession();
        if (cancelled) return;
        if (user?.role === "staff") {
          router.replace("/admin/orders");
          return;
        }
        const [s, o] = await Promise.all([
          apiClient<AdminStats>("/api/v1/admin/stats"),
          apiClient<{ items: AdminOrder[] }>("/api/v1/admin/orders").catch(() => ({ items: [] as AdminOrder[] })),
        ]);
        if (!cancelled) {
          setStats(s);
          setOrders(o.items ?? []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load admin stats");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, router]);

  const cards = stats
    ? [
        { label: "Products", value: stats.products.toLocaleString("en-IN"), note: "Across all departments", icon: PackageCheck },
        { label: "Live banners", value: String(stats.live_banners), note: "Showing on the storefront now", icon: ImageIcon },
        { label: "Live offers", value: String(stats.live_deals), note: "Products with an active deal", icon: BadgePercent },
        { label: "Users", value: String(stats.users), note: "Customers and team accounts", icon: Users },
        { label: "Team accounts", value: String(stats.team_users ?? 0), note: "Staff, managers and admins", icon: Users },
        { label: "Pending products", value: String(stats.pending_products), note: "Waiting for review", icon: PackageCheck },
        { label: "Paid orders", value: String(stats.paid_orders), note: `Of ${stats.orders} total orders`, icon: Receipt },
        { label: "Paid revenue", value: formatBDT(stats.paid_revenue), note: "Sum of paid orders", icon: Receipt },
      ]
    : [];

  return (
    <>
      <AdminPageHeader
        title="Dashboard"
        description="Run the RigBd storefront: merchandising, offers, products and orders."
      >
        <Link href="/admin/banners/new" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Plus aria-hidden="true" /> New banner
        </Link>
        <Link href="/admin/offers/new" className={buttonVariants({ variant: "primary", size: "sm" })}>
          <Plus aria-hidden="true" /> New offer
        </Link>
      </AdminPageHeader>

      {error ? <AdminError message={error} onRetry={() => { setLoading(true); setReloadKey((k) => k + 1); }} /> : null}
      {loading && !stats ? <AdminLoading label="Loading store overview…" /> : null}

      {stats ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <div key={card.label} className="rounded-[var(--radius-card)] border border-border bg-surface-1 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-muted-foreground">{card.label}</p>
                  <card.icon className="size-4 text-primary-ink" aria-hidden="true" />
                </div>
                <p className="price mt-2 text-[1.9rem] leading-none">{card.value}</p>
                <p className="mt-1.5 text-xs text-muted-foreground">{card.note}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
            <AdminPanel className="p-5">
              <h2 className="font-display text-xl leading-none">Needs attention</h2>
              <ul className="mt-3 flex flex-col divide-y divide-border text-sm">
                <li className="flex items-center justify-between gap-3 py-2.5">
                  <span>
                    <span className="font-medium">Product listings</span>
                    <span className="block text-xs text-muted-foreground">Listings waiting for review before going live</span>
                  </span>
                  <Link href="/admin/products" className="shrink-0 text-sm font-semibold text-primary-ink underline underline-offset-4">
                    {stats.pending_products} pending
                  </Link>
                </li>
                <li className="flex items-center justify-between gap-3 py-2.5">
                  <span>
                    <span className="font-medium">Orders &amp; fulfilment</span>
                    <span className="block text-xs text-muted-foreground">Confirm, pack, ship and deliver RigBd orders</span>
                  </span>
                  <Link href="/admin/orders" className="shrink-0 text-sm font-semibold text-primary-ink underline underline-offset-4">
                    Open queue
                  </Link>
                </li>
                <li className="flex items-center justify-between gap-3 py-2.5">
                  <span>
                    <span className="font-medium">Ended offers</span>
                    <span className="block text-xs text-muted-foreground">Offers past their end date stop showing discounts automatically</span>
                  </span>
                  <Link href="/admin/offers" className="shrink-0 text-sm font-semibold text-primary-ink underline underline-offset-4">
                    Review offers
                  </Link>
                </li>
              </ul>
            </AdminPanel>

            <AdminPanel className="overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                <h2 className="font-display text-xl leading-none">Recent orders</h2>
                <Link href="/admin/orders" className="text-xs font-semibold text-primary-ink underline underline-offset-4">
                  View all
                </Link>
              </div>
              {orders.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted-foreground">No orders yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {orders.slice(0, 5).map((order) => (
                    <li key={order.id}>
                      <Link href={`/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-accent/50">
                        <span className="min-w-0">
                          <span className="block font-mono text-sm font-semibold">{order.order_number}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {order.buyer_name} · {formatOrderDate(order.created_at)}
                          </span>
                        </span>
                        <span className="flex items-center gap-3">
                          <Badge
                            tone={order.payment_status === "paid" ? "success" : order.payment_status === "failed" ? "danger" : "warning"}
                            variant="soft"
                            className={cn("capitalize")}
                          >
                            {order.payment_status}
                          </Badge>
                          <span className="price text-base">{formatBDT(order.total)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </AdminPanel>
          </div>

          <div className="mt-5 rounded-[var(--radius-card)] border border-border bg-surface-2/50 p-4 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">How storefront merchandising works</p>
            <p className="mt-1 leading-relaxed">
              Active banners appear on the home hero, promo grid or top strip automatically during their scheduled
              window. Offers lower the product&apos;s price and show the regular price struck through until the offer ends;
              when an offer expires, only the current price is shown and the discount is removed.
            </p>
          </div>
        </>
      ) : null}
    </>
  );
}
