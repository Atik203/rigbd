import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SiteHeader } from "@/components/site-header";

import "./globals.css";

export const metadata: Metadata = {
  title: "RigBd — Tech Shop & Custom PC Builder",
  description:
    "Multi-vendor tech shop with a compatibility-verified PC Build Advisor. Demo prices and stock are illustrative.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <SiteHeader />
        {children}
        <footer className="border-t py-6 text-center text-xs text-muted-foreground">
          RigBd demo store — prices and stock are illustrative. Product names belong to
          their owners; no affiliation.
        </footer>
      </body>
    </html>
  );
}
