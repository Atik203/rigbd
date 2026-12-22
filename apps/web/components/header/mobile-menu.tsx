"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BadgePercent, ChevronDown, ChevronRight, Cpu, LogOut, Search, ShieldCheck, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { ChipMark } from "@/components/chip-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { apiClient, type SessionUser } from "@/lib/api";
import { emitCartCount } from "@/lib/cart-events";
import type { ResolvedNavGroup } from "@/lib/catalog";
import { useModalDialog } from "@/lib/use-modal-dialog";
import { cn } from "@/lib/utils";

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
  onOpenSearch: () => void;
  groups: ResolvedNavGroup[];
  user: SessionUser | null;
}

export function MobileMenu({ open, onClose, onOpenSearch, groups, user }: MobileMenuProps) {
  const router = useRouter();
  const dialogRef = useModalDialog(open, onClose);
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await apiClient("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // best-effort; refresh resyncs
    }
    setBusy(false);
    onClose();
    emitCartCount(0);
    router.refresh();
    router.push("/");
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label="Site menu"
      className="fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-[min(88vw,360px)] max-w-none bg-surface-1 p-0 text-foreground backdrop:bg-black/55"
    >
      <div
        className="flex h-full flex-col"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) onClose();
        }}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
          <Link href="/" className="flex items-center gap-2 text-foreground" aria-label="RigBd home">
            <ChipMark className="h-8 w-8" />
            <span className="font-display text-2xl leading-none">RigBd</span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-foreground hover:bg-accent"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-8 pt-4">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex h-11 w-full items-center gap-2.5 rounded-[var(--radius-control)] border border-border-strong bg-surface-2 px-3 text-left text-sm text-muted-foreground hover:border-foreground"
          >
            <Search className="size-4 shrink-0" aria-hidden="true" />
            Search products, brands and departments…
          </button>

          <Link
            href="/build-advisor"
            className="on-chrome mt-3 flex items-center justify-between gap-3 rounded-[var(--radius-card)] bg-board px-4 py-3.5 text-board-fg"
          >
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 font-display text-lg leading-none">
                <ShieldCheck className="size-4 text-copper" aria-hidden="true" />
                Build Advisor
              </span>
              <span className="mt-1 block text-xs text-board-muted">Describe a PC — RigCheck proves it fits.</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-copper" aria-hidden="true" />
          </Link>

          <Link
            href="/pc-builder"
            className="on-chrome mt-2 flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-board-line bg-board-2 px-4 py-3 text-board-fg"
          >
            <span className="flex items-center gap-1.5 font-display text-lg leading-none">
              <Cpu className="size-4 text-copper" aria-hidden="true" />
              PC Builder
            </span>
            <span className="flex items-center gap-1.5 text-xs text-board-muted">
              Pick parts manually <ChevronRight className="size-4 shrink-0 text-copper" aria-hidden="true" />
            </span>
          </Link>

          <Link
            href="/catalog?deal=1&sort=discount"
            className="mt-2 flex h-11 items-center gap-2.5 rounded-[var(--radius-control)] border border-border px-3 text-sm font-semibold text-foreground hover:bg-accent"
          >
            <BadgePercent className="size-4 text-primary-ink" aria-hidden="true" />
            Current offers
            <ChevronRight className="ml-auto size-4 text-muted-foreground" aria-hidden="true" />
          </Link>

          <p className="mt-5 px-1 text-xs font-semibold text-muted-foreground">Shop by department</p>
          <nav aria-label="Departments" className="mt-1.5">
            {groups.map((group, gi) => (
              <details key={group.id} open={gi === 0} className="group border-b border-border last:border-b-0">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-[var(--radius-control)] px-2 py-3 font-display text-lg leading-none text-foreground hover:bg-accent [&::-webkit-details-marker]:hidden">
                  {group.label}
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <ul className="pb-2">
                  {group.categories.map((c) => {
                    const Icon = c.icon;
                    return (
                      <li key={c.slug}>
                        <Link
                          href={`/catalog?category=${c.slug}`}
                          className="flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-2 py-2 text-sm font-medium text-foreground hover:bg-accent"
                        >
                          <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-control)] bg-primary-soft text-primary-ink">
                            <Icon className="size-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1 truncate">{c.label}</span>
                          <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </details>
            ))}
          </nav>
          <Link
            href="/catalog"
            className="mt-1 flex h-11 items-center gap-2 rounded-[var(--radius-control)] px-2 text-sm font-semibold text-primary-ink hover:bg-accent"
          >
            All products
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>

          <div className="mt-5 border-t border-border pt-4">
            {user ? (
              <>
                <div className="rounded-[var(--radius-card)] border border-border bg-surface-2/60 px-3 py-2.5">
                  <p className="truncate text-sm font-semibold">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  {user.role !== "customer" ? (
                    <Badge tone="copper" variant="soft" className="mt-1.5 capitalize">
                      {user.role}
                    </Badge>
                  ) : null}
                </div>
                <nav aria-label="Account" className="mt-2 flex flex-col">
                  <DrawerLink href="/orders">My orders</DrawerLink>
                  <DrawerLink href="/account/builds">My builds</DrawerLink>
                  <DrawerLink href="/cart">Cart</DrawerLink>
                  <DrawerLink href="/build-advisor">Build Advisor</DrawerLink>
                  <DrawerLink href="/pc-builder">PC Builder</DrawerLink>
                  {user.role !== "customer" ? (
                    <DrawerLink href={user.role === "staff" ? "/admin/orders" : "/admin"}>
                      {user.role === "admin" ? "Admin console" : user.role === "manager" ? "Manager console" : "Operations console"}
                    </DrawerLink>
                  ) : null}
                </nav>
                <button
                  type="button"
                  onClick={logout}
                  disabled={busy}
                  className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-2 text-sm font-medium text-destructive hover:bg-destructive-soft disabled:opacity-60"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  {busy ? "Signing out…" : "Sign out"}
                </button>
              </>
            ) : (
              <>
                <div className="flex gap-2">
                  <Link href="/login" className={cn(buttonVariants({ variant: "primary" }), "flex-1")}>
                    Sign in
                  </Link>
                  <Link href="/register" className={cn(buttonVariants({ variant: "outline" }), "flex-1")}>
                    Create account
                  </Link>
                </div>
                <nav aria-label="Account links" className="mt-2 flex flex-col">
                  <DrawerLink href="/orders">Track an order</DrawerLink>
                  <DrawerLink href="/build-advisor">Build Advisor</DrawerLink>
                  <DrawerLink href="/pc-builder">PC Builder</DrawerLink>
                </nav>
              </>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
            <span className="text-sm font-medium">Appearance</span>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </dialog>
  );
}

function DrawerLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex min-h-11 items-center justify-between gap-2 rounded-[var(--radius-control)] px-2 py-2 text-sm font-medium text-foreground hover:bg-accent"
    >
      {children}
      <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
