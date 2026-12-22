# Changelog

All notable changes to RigBd are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning aims to
follow [Semantic Versioning](https://semver.org/) once released.

## [Unreleased]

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
