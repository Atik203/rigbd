# Changelog

All notable changes to RigBd are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning aims to
follow [Semantic Versioning](https://semver.org/) once released.

## [Unreleased]

### Deployment (Vercel)

- Web (`rigbd-web`) and API (`rigbd-api`, Express as a serverless function, region sin1) deployed to Vercel production with env vars, pooler-safe Postgres options (`prepare:false`, TLS), `/api` rewrites, and a real Stripe webhook endpoint. Live production smoke: login, OpenAI intent extraction, build (৳149,445), cart, Stripe PaymentIntent → card confirm → webhook → order paid.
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
