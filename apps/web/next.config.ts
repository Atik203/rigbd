import type { NextConfig } from "next";

// Product photos are reference hotlinks from these retailer CDNs until licensed
// assets move to Supabase Storage (see docs/DATA_SOURCES.md). Keep this list in
// sync with the catalog; never widen it to a wildcard. The CSP hash/nonce
// policy lives in proxy.ts.
const PRODUCT_IMAGE_HOSTS = [
  "www.startech.com.bd",
  "gadgetnovabd.com",
  "www.techlandbd.com",
  "www.ryans.com",
  "vibegaming.com.bd",
  "techdiversitybd.com",
  "ggezgadgets.com",
];

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      ...PRODUCT_IMAGE_HOSTS.map((hostname) => ({ protocol: "https" as const, hostname })),
      // Future licensed assets in Supabase Storage (public bucket URLs).
      { protocol: "https" as const, hostname: "*.supabase.co" },
    ],
  },
  async headers() {
    return [{ source: "/(.*)", headers: SECURITY_HEADERS }];
  },
  async rewrites() {
    const apiBase = process.env.API_INTERNAL_URL ?? "http://localhost:4000";
    return [{ source: "/api/:path*", destination: `${apiBase}/api/:path*` }];
  },
};

export default nextConfig;
