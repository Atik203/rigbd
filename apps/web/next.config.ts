import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    // Demo reference images hotlink source CDNs; licensed Supabase images use *.supabase.co
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  async rewrites() {
    const apiBase = process.env.API_INTERNAL_URL ?? "http://localhost:4000";
    return [{ source: "/api/:path*", destination: `${apiBase}/api/:path*` }];
  },
};

export default nextConfig;
