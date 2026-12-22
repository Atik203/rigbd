import type { Metadata, Viewport } from "next";
import { Anton, IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";

import { SiteHeader } from "@/components/site-header";

import "./globals.css";

const display = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-anton",
  display: "swap",
});

const sans = IBM_Plex_Sans({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-plex",
  display: "swap",
});

const mono = JetBrains_Mono({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RigBd — Tech Shop & Custom PC Builder",
  description:
    "Multi-vendor tech shop with a compatibility-verified PC Build Advisor. Demo prices and stock are illustrative.",
};

export const viewport: Viewport = {
  themeColor: "#f3efe4",
};

const themeInit = `(function(){try{var t=localStorage.getItem("rigbd-theme");var d=t==="dark"||(t!== "light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var el=document.documentElement;el.classList.toggle("dark",d);el.style.colorScheme=d?"dark":"light";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#0f100b":"#f3efe4");}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${display.variable} ${sans.variable} ${mono.variable}`}
    >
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
        <footer className="border-t border-border bg-card">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="font-mono uppercase tracking-wider">
              RIGBD / TECH SHOP &amp; CUSTOM PC BUILDER
            </p>
            <p className="max-w-xl">
              Demo store — prices and stock are illustrative. Product names belong to their
              owners; no affiliation. Specifications verified from public listings; check the
              manufacturer page for the authoritative sheet.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
