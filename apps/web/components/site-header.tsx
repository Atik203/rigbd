"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ChipMark } from "@/components/chip-mark";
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
    <header className="sticky top-0 z-40 border-b border-border bg-background/92 backdrop-blur">
      <div className="border-b border-border">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-1.5 text-xs text-muted-foreground sm:px-6">
          <span>Free delivery on orders over ৳50,000</span>
          <span className="hidden sm:inline">Delivery across Bangladesh</span>
        </div>
      </div>
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 text-foreground" aria-label="RigBd home">
          <ChipMark className="h-9 w-9 shrink-0" />
          <span className="leading-none">
            <span className="block font-display text-[1.65rem] leading-none tracking-tight">RigBd</span>
            <span className="mt-1 hidden text-[11px] leading-none text-muted-foreground md:block" lang="bn">
              টেক শপ ও পিসি বিল্ডার
            </span>
          </span>
        </Link>

        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <Link href="/catalog" className="hidden px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline">
            Catalog
          </Link>
          <Link href="/build-advisor" className="hidden px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline">
            Build Advisor
          </Link>
          <Link href="/cart" className="px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            Cart
          </Link>
          <Link href="/orders" className="hidden px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground md:inline">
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
              <Link href="/login" className={cn(buttonVariants({ size: "sm", variant: "ghost" }))}>
                Log in
              </Link>
              <Link href="/register" className={cn(buttonVariants({ size: "sm" }))}>
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
