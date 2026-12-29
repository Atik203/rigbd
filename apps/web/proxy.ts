import { NextRequest, NextResponse } from "next/server";

/**
 * Per-request nonce Content-Security-Policy for HTML documents (Next.js 16
 * proxy convention, formerly middleware).
 *
 * Next.js reads the nonce from the request CSP header and attaches it to its
 * own framework scripts/styles; our inline theme script (app/layout.tsx) and
 * JSON-LD blocks read `x-nonce` explicitly.
 *
 * Caching is unchanged: pages were already dynamically rendered for the
 * session-aware header, and public data is still served from Next's Data Cache
 * (`apiServerCached`) plus the Vercel CDN (`s-maxage` on public API GETs).
 * Static metadata routes and assets are excluded by the matcher below.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";

  const csp = [
    "default-src 'self'",
    // strict-dynamic lets nonced Next.js chunks load Stripe.js; the host entry
    // and 'self' are fallbacks for browsers without strict-dynamic support.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://js.stripe.com${isDev ? " 'unsafe-eval'" : ""}`,
    // Inline style attributes (meters, CSS custom properties) cannot carry a nonce.
    "style-src 'self' 'unsafe-inline'",
    // Reference product photos are hotlinked from retailer CDNs (docs/DATA_SOURCES.md).
    "img-src 'self' blob: data: https:",
    "font-src 'self' data:",
    `connect-src 'self' https://api.stripe.com${isDev ? " ws: wss:" : ""}`,
    "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://*.stripe.com",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  // Forward the nonce (and CSP) to the renderer, then echo CSP on the response.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("content-security-policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Skip API rewrites, Next internals, static files and static metadata routes.
      source:
        "/((?!api|_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sitemap.xml|.*\\.(?:png|jpe?g|gif|webp|svg|ico|css|js|map|txt|xml|webmanifest)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
