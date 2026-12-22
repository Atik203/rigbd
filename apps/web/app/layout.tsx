import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: "RigBd — Tech Shop & Custom PC Builder",
  description:
    "Multi-vendor tech shop with a compatibility-verified PC Build Advisor. Demo prices and stock are illustrative.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
