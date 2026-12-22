import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";

import { AdminShell } from "@/components/admin/admin-shell";
import { buttonVariants } from "@/components/ui/button";
import { apiServer, withCookie, type SessionUser } from "@/lib/api";

export const metadata: Metadata = {
  title: { absolute: "Console — RigBd" },
  robots: { index: false, follow: false },
};

const CONSOLE_ROLES = ["admin", "manager", "staff"];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const cookie = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  let user: SessionUser | null = null;
  if (cookie) {
    try {
      const data = await apiServer<{ user: SessionUser | null }>("/api/v1/auth/session", withCookie(cookie));
      user = data.user;
    } catch {
      user = null;
    }
  }

  if (!user) redirect("/login?next=/admin");

  if (!CONSOLE_ROLES.includes(user.role)) {
    return (
      <main className="container-page flex min-h-[65vh] flex-col items-center justify-center py-16 text-center">
        <span className="grid size-12 place-items-center rounded-full border-2 border-destructive bg-destructive-soft text-destructive">
          <ShieldAlert className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-display text-3xl leading-none">Team access required</h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          You are signed in as {user.email}, which is a customer account. Sign in with a RigBd team account to manage
          orders, catalog and merchandising.
        </p>
        <Link href="/" className={buttonVariants({ variant: "outline", className: "mt-5" })}>
          Back to the store
        </Link>
      </main>
    );
  }

  return <AdminShell user={user}>{children}</AdminShell>;
}
