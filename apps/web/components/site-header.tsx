"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import { cn } from "@/lib/utils";

interface MeUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

const TICKER = [
  "RIGCHECK-VERIFIED BUILDS",
  "1,660 PARTS IN CATALOG",
  "DEMO STORE — PRICES ILLUSTRATIVE",
  "DHAKA, BANGLADESH",
  "BUILD ADVISOR: DESCRIBE → CONFIRM → VERIFIED",
];

function TickerRow() {
  return (
    <span className="inline-flex shrink-0 items-center">
      {TICKER.map((t) => (
        <span key={t} className="inline-flex items-center whitespace-nowrap">
          <span className="px-4">{t}</span>
          <span aria-hidden="true" className="text-primary">
            ◆
          </span>
        </span>
      ))}
    </span>
  );
}

export function SiteHeader() {
  const router = useRouter();
  const [user, setUser] = useState<MeUser | null>(null);

  useEffect(() => {
    apiClient<{ user: MeUser | null }>("/api/v1/auth/session")
      .then((d) => setUser(d.user))
      .catch(() => setUser(null));
  }, []);

  async function logout() {
    try {
      await apiClient("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // cookie clear is best-effort on the client
    }
    setUser(null);
    router.refresh();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-foreground/20 bg-background/92 backdrop-blur">
      <div className="marquee border-b border-foreground/15 bg-foreground text-background" aria-hidden="true">
        <div className="marquee-track py-1 font-mono text-[10px] font-medium uppercase tracking-[0.18em]">
          <TickerRow />
          <TickerRow />
        </div>
      </div>
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5" aria-label="RigBd home">
          <span className="grid h-9 w-9 place-items-center rounded-[var(--radius)] bg-primary font-display text-xl leading-none text-primary-foreground">
            R
          </span>
          <span className="leading-none">
            <span className="block font-display text-2xl tracking-wide">RIGBD</span>
            <span className="mt-0.5 hidden font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground md:block">
              Tech shop · PC builder
            </span>
          </span>
        </Link>

        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/catalog"
            className="hidden px-2 py-1 font-mono text-xs font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground sm:inline"
          >
            Catalog
          </Link>
          <Link
            href="/build-advisor"
            className="hidden px-2 py-1 font-mono text-xs font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground sm:inline"
          >
            Build Advisor
          </Link>
          <Link
            href="/cart"
            className="px-2 py-1 font-mono text-xs font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
          >
            Cart
          </Link>
          <Link
            href="/orders"
            className="hidden px-2 py-1 font-mono text-xs font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground md:inline"
          >
            Orders
          </Link>

          <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-border sm:block" />
          <ThemeToggle />

          {user ? (
            <>
              <span className="hidden max-w-28 truncate px-1 text-xs text-muted-foreground lg:inline" title={user.email}>
                {user.name}
              </span>
              <Button size="sm" variant="outline" onClick={logout}>
                Logout
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className={cn(buttonVariants({ size: "sm", variant: "ghost" }))}
              >
                Login
              </Link>
              <Link href="/register" className={cn(buttonVariants({ size: "sm" }), "hard-shadow-sm")}>
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
