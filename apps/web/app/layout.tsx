import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Rajdhani, Saira_Condensed } from "next/font/google";
import { headers } from "next/headers";
import type { ReactNode } from "react";

import { HideOnAdmin } from "@/components/site-chrome-visibility";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Toaster } from "@/components/ui/toaster";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, OG_IMAGE, SITE_LOCALE, SITE_NAME, SITE_URL } from "@/lib/seo";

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

const siteVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: "%s — RigBd",
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "RigBd",
    "tech shop Bangladesh",
    "PC builder Bangladesh",
    "custom PC builder",
    "computer components Dhaka",
    "gaming PC Bangladesh",
    "GPU price in Bangladesh",
    "AI Build Advisor",
    "RigCheck",
    "Cash on Delivery",
    "laptops Bangladesh",
    "monitors Bangladesh",
  ],
  authors: [{ name: "Atikur Rahaman", url: "https://github.com/Atik203" }],
  creator: "Atikur Rahaman",
  publisher: SITE_NAME,
  category: "shopping",
  openGraph: {
    type: "website",
    locale: SITE_LOCALE,
    url: SITE_URL,
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [{ url: OG_IMAGE.url, width: OG_IMAGE.width, height: OG_IMAGE.height, alt: OG_IMAGE.alt }],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [OG_IMAGE.url],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  ...(siteVerification ? { verification: { google: siteVerification } } : {}),
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: "#f2f4f1",
  viewportFit: "cover",
};

const themeInit = `(function(){try{var t=localStorage.getItem("rigbd-theme");var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var el=document.documentElement;el.classList.toggle("dark",d);el.style.colorScheme=d?"dark":"light";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#071a13":"#f2f4f1");}catch(e){}})();`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  // CSP nonce injected per request by proxy.ts; inline scripts must carry it.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang="en" suppressHydrationWarning className={`${saira.variable} ${hind.variable} ${rajdhani.variable}`}>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeInit }} />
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
