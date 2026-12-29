"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ClipboardList,
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  Percent,
  RotateCcw,
  Users,
  X,
} from "lucide-react";

import { ChipMark } from "@/components/chip-mark";
import { apiClient, type SessionUser } from "@/lib/api";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true, roles: ["admin", "manager"] },
  { href: "/admin/orders", label: "Orders & fulfilment", icon: ClipboardList, roles: ["admin", "manager", "staff"] },
  { href: "/admin/returns", label: "Returns & refunds", icon: RotateCcw, roles: ["admin", "manager", "staff"] },
  { href: "/admin/products", label: "Products", icon: PackageCheck, roles: ["admin", "manager"] },
  { href: "/admin/offers", label: "Offers", icon: Percent, roles: ["admin", "manager"] },
  { href: "/admin/banners", label: "Banners", icon: ImageIcon, roles: ["admin", "manager"] },
  { href: "/admin/users", label: "Team & roles", icon: Users, roles: ["admin"] },
];

function consoleName(role: string): string {
  if (role === "admin") return "Admin console";
  if (role === "manager") return "Manager console";
  return "Operations console";
}

export function AdminShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await apiClient("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // best-effort; layout guard will re-check on refresh
    }
    setBusy(false);
    router.push("/");
    router.refresh();
  }

  const links = NAV.filter((item) => item.roles.includes(user.role));
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  const navLinks = (
    <nav aria-label="Team console sections" className="flex flex-col gap-0.5">
      {links.map((item) => {
        const active = isActive(item.href, item.exact);
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            onClick={() => setMobileOpen(false)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "bg-white/12 text-chrome-fg" : "text-chrome-muted hover:bg-white/8 hover:text-chrome-fg",
            )}
          >
            <item.icon className="size-4 shrink-0" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#admin-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-[var(--radius-control)] focus:bg-foreground focus:px-4 focus:py-2 focus:text-background"
      >
        Skip to admin content
      </a>

      {/* Desktop sidebar */}
      <aside className="on-chrome fixed inset-y-0 left-0 z-40 hidden w-60 flex-col bg-chrome-deep text-chrome-fg lg:flex">
        <div className="border-b border-chrome-line px-5 py-5">
          <Link href={user.role === "staff" ? "/admin/orders" : "/admin"} prefetch={false} className="flex items-center gap-2.5" aria-label="RigBd team console">
            <ChipMark className="h-9 w-9 shrink-0" />
            <span className="leading-none">
              <span className="block font-display text-xl leading-none">RigBd</span>
              <span className="mt-1 block text-[11px] text-chrome-muted">{consoleName(user.role)}</span>
            </span>
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">{navLinks}</div>
        <div className="border-t border-chrome-line px-3 py-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-sm font-medium text-chrome-muted hover:bg-white/8 hover:text-chrome-fg"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            View storefront
          </Link>
          <div className="mt-3 border-t border-chrome-line px-3 pt-3">
            <p className="truncate text-sm font-semibold text-chrome-fg">{user.name}</p>
            <p className="truncate text-xs text-chrome-muted">{user.email}</p>
            <span className="mt-1.5 inline-flex rounded-full border border-chrome-line bg-white/5 px-2 py-0.5 text-[10px] font-semibold capitalize text-chrome-accent">
              {user.role}
            </span>
          </div>
          <button
            type="button"
            onClick={logout}
            disabled={busy}
            className="mt-2 flex w-full items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-sm font-medium text-chrome-muted hover:bg-white/8 hover:text-chrome-fg disabled:opacity-50"
          >
            <LogOut className="size-4" aria-hidden="true" />
            {busy ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="on-chrome sticky top-0 z-40 bg-chrome-deep text-chrome-fg lg:hidden">
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <Link href={user.role === "staff" ? "/admin/orders" : "/admin"} prefetch={false} className="flex items-center gap-2" aria-label="RigBd team console">
            <ChipMark className="h-8 w-8 shrink-0" />
            <span className="font-display text-xl leading-none">RigBd {user.role === "staff" ? "Ops" : "Team"}</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-controls="admin-mobile-nav"
            aria-label={mobileOpen ? "Close admin menu" : "Open admin menu"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] hover:bg-white/10"
          >
            {mobileOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>
        {mobileOpen ? (
          <div id="admin-mobile-nav" className="border-t border-chrome-line px-3 pb-4 pt-3">
            {navLinks}
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-chrome-line pt-3">
              <Link href="/" className="px-2 text-sm font-medium text-chrome-muted hover:text-chrome-fg">
                View storefront
              </Link>
              <button
                type="button"
                onClick={logout}
                disabled={busy}
                className="flex items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-sm font-medium text-chrome-muted hover:text-chrome-fg disabled:opacity-50"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <main id="admin-content" tabIndex={-1} className="outline-none lg:pl-60">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-9">{children}</div>
      </main>
    </div>
  );
}
