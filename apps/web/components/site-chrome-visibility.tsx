"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Renders storefront chrome (header/footer) everywhere except the admin console. */
export function HideOnAdmin({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  return <>{children}</>;
}
