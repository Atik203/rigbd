import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Rajdhani, Saira_Condensed } from "next/font/google";
import type { ReactNode } from "react";

import { HideOnAdmin } from "@/components/site-chrome-visibility";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Toaster } from "@/components/ui/toaster";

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
  title: {
    default: "RigBd — Tech Shop & Custom PC Builder",
    template: "%s — RigBd",
  },
  description:
    "Tech shop for components, laptops, monitors and gadgets in Bangladesh, with a RigCheck-verified PC Build Advisor.",
};

export const viewport: Viewport = {
  themeColor: "#f2f4f1",
  viewportFit: "cover",
};

const themeInit = `(function(){try{var t=localStorage.getItem("rigbd-theme");var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var el=document.documentElement;el.classList.toggle("dark",d);el.style.colorScheme=d?"dark":"light";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#071a13":"#f2f4f1");}catch(e){}})();`;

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
        <HideOnAdmin>
          <SiteHeader />
        </HideOnAdmin>
        <div id="main" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </div>
        <HideOnAdmin>
          <SiteFooter />
        </HideOnAdmin>
        <Toaster />
      </body>
    </html>
  );
}
