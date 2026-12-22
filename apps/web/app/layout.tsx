import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Rajdhani, Saira_Condensed } from "next/font/google";
import type { ReactNode } from "react";

import { SiteHeader } from "@/components/site-header";

import "./globals.css";

// Display: condensed technical grotesque for headings (natural case).
const saira = Saira_Condensed({
  weight: ["600", "700", "800"],
  subsets: ["latin"],
  variable: "--font-saira",
  display: "swap",
});

// Body: bilingual by design — Hind Siliguri covers Bangla and Latin.
const hind = Hind_Siliguri({
  weight: ["400", "500", "600", "700"],
  subsets: ["bengali", "latin"],
  variable: "--font-hind",
  display: "swap",
});

// Numbers, designators, prices: Rajdhani (squared technical numerals).
const rajdhani = Rajdhani({
  weight: ["500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-rajdhani",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RigBd — Tech Shop & Custom PC Builder",
  description:
    "Tech shop for components, laptops, monitors and gadgets in Bangladesh, with a RigCheck-verified PC Build Advisor. Demo prices and stock are illustrative.",
};

export const viewport: Viewport = {
  themeColor: "#f1f4ed",
};

const themeInit = `(function(){try{var t=localStorage.getItem("rigbd-theme");var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var el=document.documentElement;el.classList.toggle("dark",d);el.style.colorScheme=d?"dark":"light";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#0a2219":"#f1f4ed");}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${saira.variable} ${hind.variable} ${rajdhani.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="flex min-h-screen flex-col bg-background font-sans text-foreground antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-[var(--radius)] focus:bg-foreground focus:px-4 focus:py-2 focus:text-background"
        >
          Skip to content
        </a>
        <SiteHeader />
        <div id="main" className="flex-1">
          {children}
        </div>
        <footer className="mt-16 border-t border-border bg-card">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="font-display text-lg text-foreground">RigBd</p>
            <p className="max-w-2xl text-xs leading-relaxed">
              Demo store — prices and stock are illustrative. Product names belong to their
              owners; no affiliation. Specifications are collected from public listings; check
              the manufacturer page for the authoritative sheet.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
