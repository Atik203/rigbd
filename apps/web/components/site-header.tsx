"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { apiClient } from "@/lib/api";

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
    apiClient<{ user: MeUser }>("/api/v1/auth/me")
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
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="text-lg font-bold tracking-tight">
          RigBd
          <span className="ml-2 hidden text-xs font-normal text-muted-foreground sm:inline">
            Tech Shop &amp; Custom PC Builder
          </span>
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          <Link href="/catalog" className="px-2 py-1 hover:underline">
            Catalog
          </Link>
          <Link href="/cart" className="px-2 py-1 hover:underline">
            Cart
          </Link>
          <Link href="/orders" className="px-2 py-1 hover:underline">
            Orders
          </Link>
          <span className="px-2 py-1 text-muted-foreground" title="Coming in Phase 3">
            Build Advisor
          </span>
          {user ? (
            <>
              <span className="hidden px-2 text-muted-foreground sm:inline">{user.name}</span>
              <Button size="sm" variant="outline" onClick={logout}>
                Logout
              </Button>
            </>
          ) : (
            <>
              <Link href="/login" className="px-2 py-1 hover:underline">
                Login
              </Link>
              <Link href="/register" className={buttonVariants({ size: "sm" })}>
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
