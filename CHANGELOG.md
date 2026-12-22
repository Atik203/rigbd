# Changelog

All notable changes to RigBd are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning aims to
follow [Semantic Versioning](https://semver.org/) once released.

## [Unreleased]

### Added — Storefront redesign v2, merchandising, admin console & Spec Bench (2026-12-23)

- **Header & navigation** — green chrome header with search-first brand row, scoped search suggestions (products/categories/brands, keyboard combobox, recent searches), category mega menu (curated groups + All Categories), Offers + Build Advisor entries, account menu, live cart badge, admin-managed top strip, mobile drawer and full-screen search overlay.
- **Home page** — admin-managed hero carousel (board/ink/copper themes, image or 3D visual), overlapping value strip, 20-department icon grid, current-offers rail, Build Advisor band, popular product tabs, GPU/laptop spotlights, promo cards, brand grid and FAQ. The hero includes an interactive 3D exploded mainboard (`three` + `@react-three/fiber`, lazily mounted, pointer parallax, explode toggle, part callouts, SVG poster fallback, mobile/reduced-motion/no-WebGL gating).
- **Product pages** — rebuilt as an interactive brochure: zoom/pin gallery on a board-green stage, offer countdown, key-spec tiles, sticky section nav and mobile buy bar, spec-derived highlights, category spec stories and buying guides, full grouped spec sheet (collapsible, copy, print), review distribution + filters + star review form, compare table, related products, recently viewed and JSON-LD.
- **Spec Bench (3D)** — GPU and monitor feature stories with a procedural schematic built only from real specs (GPU length, 1 block per GB of VRAM, power target; monitor aspect, refresh sweep, size), scroll-synced chapters, exploded view and callouts, plus RigCheck meters (GPU fit check, PSU headroom; monitor PPI and refresh comparison). Poster fallback on mobile, reduced motion or no WebGL.
- **Catalog v2** — department masthead, sibling chips and quick filters, sticky filter sidebar (search, department, brand, price presets, rating, stock), mobile filter disclosure, auto-submitting sort, active filter chips, pagination, offer filter/sort and dedicated empty/error states.
- **Merchandising backend & admin console** — `banners` table and `products.deal_ends_at` migration; public `/banners`, `/search/suggest`, `/merchandising/home`; admin banner CRUD, offers (regular/sale/end date), extended stats; 5 launch banners + 12 launch offers seeded (`seed:merch`); `/admin` console (dashboard, banners, offers, product approvals, sellers, orders) guarded by admin role with storefront chrome hidden on admin routes and `/login?next=` redirect support.
- **Design system v2** — cool silkscreen canvas, deep board/chrome green surfaces, copper actions, sale/success/warning/info tones, shared primitives (Badge, Price, RatingStars, SectionHeader, ScrollRail), restyled product cards, 1280px container and a deep-green footer.

### Fixed

- API DB access serializes statements per process (`apps/api/src/db.ts`, one connection) so Supavisor's transaction pooler never hangs on pipelined statements under concurrent requests; verified 12 concurrent requests in ~1.6s (previously timed out).
- Vercel API build compiles `@rigbd/shared` before tracing the serverless function; production and preview deployments use `production`/`main` respectively (Vercel production branch switched from `main` to `production`; `main` kept in sync).
- Cart and checkout pages loaded forever because `GET /api/v1/cart` returned the cart directly while both pages expected `{ cart }`. The endpoint now returns `{ cart }` consistently (with PATCH/DELETE/POST), the header cart counter reads it correctly, and the cart page was rebuilt in the new design with quantity/remove actions, free-delivery progress and live header badge sync.
- Accessibility audit fixes: visible focus indicator on desktop search and quantity inputs; distinct Build Advisor CTA labels. `check_ui` on home, catalog, GPU/monitor/keyboard PDPs: 0 issues, 0px overflow, 0 focus gaps (remaining console entries are external hotlink 403s).
- `docs/PROMPTS.md` trimmed to core project prompts with a single refined `Prompt` column.

### Deployment (Vercel)

- Web (`rigbd-web`, live at https://rigbd-web.vercel.app/) and API (`rigbd-api`, deployed from the `production` branch, Express as a serverless function, region sin1) deployed to Vercel production with env vars, pooler-safe Postgres options (`prepare:false`, TLS), `/api` rewrites, and a real Stripe webhook endpoint. Live production smoke: login, OpenAI intent extraction, build (৳149,445), cart, Stripe PaymentIntent → card confirm → webhook → order paid.
- Production-tone copy: removed demo/illustrative wording across the storefront; added a multi-column footer (shop/build/account + services strip); cleaned seeded product descriptions; renamed seeded account display names; header strip now shows delivery offer.
- Second design pass ("solder-mask & silkscreen"): PCB green + copper palette (light silkscreen / dark solder-mask), Hind Siliguri (Bangla + Latin), Saira Condensed display, Rajdhani numerals, chip mark logo with Bangla tagline, bill-of-materials hero card, board traces, trace-rule dividers, pad-ring tiles; removed previous cream/terracotta look, eyebrows, hard shadows and numbered-everything pattern. `check_ui`: 0 issues and 0px overflow at 375/1280 on all pages.

### Changed — UI/UX redesign (datasheet/workshop theme — superseded by the pass above)

- New design system: Anton + IBM Plex Sans + JetBrains Mono, warm-paper light /
  carbon dark token sets, vermilion accent, dot-grid backgrounds, hard-offset
  shadows, mono spec labels, numbered section eyebrows.
- Light/dark theme toggle (persisted, no flash), branded 404 page, app icon,
  branded site footer, marquee ticker.
- ProductImage component with branded fallback for unavailable reference images;
  redesigned home, catalog, product, Build Advisor, cart, checkout, orders,
  login/register and seller pages.
- Accessibility fixes from browser audit: forms wrap inputs (Enter submits),
  labels on all filters, session probe endpoint (no 401 noise when logged out),
  mobile overflow 0px, visible focus on all controls.

### Fixed — Build Advisor quality

- Builder scoring rewritten to budget-share targets per use case, quality tiers
  (GPU tiers, NVMe over HDD, PSU efficiency), iGPU filter for office/coding
  builds, hard NVIDIA/Radeon/Arc GPU brand filter, form-factor soft filter.
- Removed 5 parse-artifact priced SKUs (e.g. ৳2 GPU) and fixed 1 price; catalog
  is 1,655 active SKUs.
- Runtime env wired: OpenAI live intent extraction verified; Stripe test
  PaymentIntent + webhook (`payment_intent.succeeded`) verified end-to-end.

### Added

- Phase 0 scaffold: pnpm monorepo (Next.js web + Express API + shared package),
  shadcn/ui setup, Supabase baseline migration (16 tables, RLS enabled),
  GitHub Actions CI (typecheck + build), prompts log, project blueprint.
- Research corpus: 2,323-product multi-site research pool and a curated
  1,660-SKU no-gap seed catalog with verified specs
  (`research/raw/seed_catalog_v3.json`).

### Planned

- Phase 1: categories + DB seed import, auth (Customer/Seller/Admin),
  catalog with search/filter/sort, product detail pages.
- Phase 2: cart, checkout, Stripe test-mode payments, order tracking.
- Phase 3: Build Advisor (scoped OpenAI intent extraction + deterministic
  RigCheck builder), saved/shared builds.
- Phase 4: real-time buyer–seller/support messaging (Socket.IO).
- Phase 5: evaluation report, hardening, deployment, final documentation.
