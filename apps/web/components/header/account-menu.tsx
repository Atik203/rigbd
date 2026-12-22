"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, ShieldCheck, User } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { apiClient, type SessionUser } from "@/lib/api";
import { emitCartCount } from "@/lib/cart-events";
import { cn } from "@/lib/utils";

export function AccountMenu({ user }: { user: SessionUser | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = "account-panel";

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function logout() {
    setBusy(true);
    try {
      await apiClient("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // cookie clear is best-effort; refresh still resyncs the header
    }
    setBusy(false);
    setOpen(false);
    emitCartCount(0);
    router.refresh();
    router.push("/");
  }

  const firstName = user?.name?.split(" ")[0] ?? "";

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] px-2 text-chrome-fg transition-colors hover:bg-white/10"
      >
        <User className="size-5 shrink-0" aria-hidden="true" />
        <span className="hidden text-left leading-tight lg:block">
          <span className="block text-[11px] text-chrome-muted">{user ? `Hello, ${firstName}` : "Hello, sign in"}</span>
          <span className="block text-sm font-semibold">Account &amp; Orders</span>
        </span>
        <ChevronDown className={cn("hidden size-3.5 text-chrome-muted transition-transform lg:block", open && "rotate-180")} aria-hidden="true" />
        <span className="sr-only lg:hidden">{user ? "Account menu" : "Sign in"}</span>
      </button>

      {open ? (
        <div
          id={panelId}
          className="absolute right-0 top-[calc(100%+10px)] z-50 w-72 overflow-hidden rounded-[var(--radius-card)] border border-border-strong bg-popover text-foreground shadow-[0_18px_40px_-22px_rgb(3_15_11/0.55)]"
        >
          {user ? (
            <>
              <div className="border-b border-border bg-surface-2/70 px-4 py-3">
                <p className="truncate text-sm font-semibold">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                {user.role !== "customer" ? (
                  <Badge tone="copper" variant="soft" className="mt-2 capitalize">
                    {user.role}
                  </Badge>
                ) : null}
              </div>
              <nav aria-label="Account" className="flex flex-col p-1.5 text-sm">
                <MenuLink href="/orders" onNavigate={() => setOpen(false)}>
                  My orders
                </MenuLink>
                <MenuLink href="/account/builds" onNavigate={() => setOpen(false)}>
                  My builds
                </MenuLink>
                <MenuLink href="/cart" onNavigate={() => setOpen(false)}>
                  Cart
                </MenuLink>
                <MenuLink href="/build-advisor" onNavigate={() => setOpen(false)}>
                  Build Advisor
                </MenuLink>
                <MenuLink href="/pc-builder" onNavigate={() => setOpen(false)}>
                  PC Builder
                </MenuLink>
                {user.role !== "customer" ? (
                  <MenuLink href={user.role === "staff" ? "/admin/orders" : "/admin"} onNavigate={() => setOpen(false)}>
                    {user.role === "admin" ? "Admin console" : user.role === "manager" ? "Manager console" : "Operations console"}
                  </MenuLink>
                ) : null}
              </nav>
              <div className="border-t border-border p-1.5">
                <button
                  type="button"
                  onClick={logout}
                  disabled={busy}
                  className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-left text-sm font-medium text-destructive hover:bg-destructive-soft disabled:opacity-60"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  {busy ? "Signing out…" : "Sign out"}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="border-b border-border bg-surface-2/70 px-4 py-3">
                <p className="text-sm font-semibold">Welcome to RigBd</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Sign in to check out, track orders and save builds.</p>
              </div>
              <div className="flex flex-col gap-2 p-3">
                <Link href="/login" onClick={() => setOpen(false)} className={cn(buttonVariants({ variant: "primary" }), "w-full")}>
                  Sign in
                </Link>
                <Link href="/register" onClick={() => setOpen(false)} className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
                  Create account
                </Link>
              </div>
              <nav aria-label="Account links" className="flex flex-col border-t border-border p-1.5 text-sm">
                <MenuLink href="/orders" onNavigate={() => setOpen(false)}>
                  Track an order
                </MenuLink>
                <MenuLink href="/build-advisor" onNavigate={() => setOpen(false)}>
                  Build Advisor
                </MenuLink>
                <MenuLink href="/pc-builder" onNavigate={() => setOpen(false)}>
                  PC Builder
                </MenuLink>
              </nav>
              <div className="flex items-start gap-2 border-t border-border bg-surface-2/50 px-4 py-2.5 text-xs text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
                RigCheck checks every build before checkout.
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function MenuLink({ href, children, onNavigate }: { href: string; children: React.ReactNode; onNavigate: () => void }) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="rounded-[var(--radius-control)] px-2.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
    >
      {children}
    </Link>
  );
}
