/** Shared SEO constants + JSON-LD builders (safe on server and client). */

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://rigbd-web.vercel.app").replace(/\/+$/, "");
export const SITE_NAME = "RigBd";
export const SITE_LOCALE = "en_US";
export const GITHUB_URL = "https://github.com/Atik203/rigbd";

export const DEFAULT_TITLE = "RigBd — Tech Shop & Custom PC Builder in Bangladesh";
export const DEFAULT_DESCRIPTION =
  "RigBd is a single-vendor tech shop and custom PC builder in Bangladesh — 1,655 components, laptops, monitors and gaming gear, an AI Build Advisor, a manual PC Builder with 12-rule RigCheck, Cash on Delivery and Stripe card payments.";

export const OG_IMAGE = {
  url: "/og-cover.jpg",
  width: 1200,
  height: 630,
  alt: "RigBd — Build it right the first time. Tech shop & custom PC builder.",
} as const;

export const LOGO_URL = `${SITE_URL}/logo.png`;
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export function absoluteUrl(path = "/"): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function absoluteImageUrl(url: string | null | undefined, fallback: string = OG_IMAGE.url): string {
  if (!url) return absoluteUrl(fallback);
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/")) return absoluteUrl(url);
  return absoluteUrl(fallback);
}

/** Serialise JSON-LD safely for inline <script> tags (< escaped). */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Wrap schema.org nodes in one @graph document. */
export function graphJsonLd(nodes: Array<Record<string, unknown>>) {
  return { "@context": "https://schema.org", "@graph": nodes };
}

export function organizationNode() {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    alternateName: "RigBd Bangladesh",
    url: SITE_URL,
    logo: { "@type": "ImageObject", url: LOGO_URL, width: 512, height: 512 },
    description: DEFAULT_DESCRIPTION,
    sameAs: [GITHUB_URL],
    areaServed: { "@type": "Country", name: "Bangladesh" },
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        url: `${GITHUB_URL}/issues`,
        availableLanguage: ["en", "bn"],
      },
    ],
  };
}

export function websiteNode() {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: SITE_NAME,
    alternateName: "RigBd — Tech Shop & Custom PC Builder",
    url: SITE_URL,
    description: DEFAULT_DESCRIPTION,
    inLanguage: ["en", "bn"],
    publisher: { "@id": ORGANIZATION_ID },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/catalog?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbNode(items: Array<{ name: string; path: string }>) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/** Default Open Graph block for pages (Next resolves relative URLs via metadataBase). */
export function openGraphFor(options: { title: string; description: string; path: string; image?: string | null }) {
  return {
    type: "website" as const,
    locale: SITE_LOCALE,
    siteName: SITE_NAME,
    title: options.title,
    description: options.description,
    url: options.path,
    images: [
      options.image
        ? { url: options.image, alt: options.title }
        : { url: OG_IMAGE.url, width: OG_IMAGE.width, height: OG_IMAGE.height, alt: OG_IMAGE.alt },
    ],
  };
}

export function twitterFor(options: { title: string; description: string; image?: string | null }) {
  return {
    card: "summary_large_image" as const,
    title: options.title,
    description: options.description,
    images: [options.image ?? OG_IMAGE.url],
  };
}
