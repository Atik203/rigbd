# Prompts Log — RigBd

GED 1005 deliverable: the core prompts used to build RigBd. Product-side prompts
(the OpenAI intent-extraction prompt shipped in the app) are versioned in code
under `apps/api/src/ai/prompts/` and listed below.

## Prompts

| Date | Prompt | Outcome / verification |
|---|---|---|
| 2026-12-22 | Build RigBd for GED 1005: a Bangladeshi tech shop and custom PC builder as a production-grade full-stack app (Next.js + TypeScript + Tailwind, Express + TypeScript, Supabase Postgres, Stripe test mode). Use AI for exactly one product step — OpenAI intent extraction for the Build Advisor; part selection, pricing and compatibility must be deterministic. Keep a curated no-gap catalog of real products without republishing retailer copy or images. | Blueprint in `docs/PROJECT_BLUEPRINT.md`; research pipeline produced 2,323 deduped candidates → 1,660 no-gap SKUs → 1,655 active after deactivating 5 bad-price rows and fixing 1 price; AI scope limited to intent extraction |
| 2026-12-22 | Phase 0: scaffold the pnpm monorepo — `apps/web` (Next.js App Router), `apps/api` (Express), `packages/shared` (Zod schemas + types), Supabase SQL migrations and GitHub Actions CI. Add repo standards (`AGENTS.md`, CONTRIBUTING, CHANGELOG, SECURITY, templates) and an MIT license that does not name third-party sites. | Install/typecheck/build pass; CI green |
| 2026-12-22 | Phase 1: implement accounts (bcrypt + httpOnly JWT cookies, customer/seller/admin roles), catalog APIs (categories, filters, brands, product detail, reviews) and storefront pages. Import the 1,660-SKU seed catalog idempotently with real specs and reference images. | Auth + catalog + storefront live; 1,655 active products across 20 departments |
| 2026-12-22 | Phase 2: implement cart, checkout and orders — server-side cart with stock caps, per-seller sub-orders, ৳60 per-seller delivery (free over ৳50,000), Stripe PaymentIntents with a signed idempotent webhook plus mock fallback, order history, cancel with restock, and the seller status flow with tracking. | Checkout → payment → seller confirmation + tracking → cancel/restock verified end to end |
| 2026-12-22 | Phase 3: build the Build Advisor — a scoped OpenAI call that extracts intent (budget, use case, preferences, confidence, missing fields) into strict JSON from English, Bangla or Banglish; a confirmation form; a deterministic budget-share builder over in-stock parts; 12-rule RigCheck checks; swap options; public share link; add-build-to-cart. Add a 30-scenario eval and unit tests. | Eval scored (budget/use accuracy, preference F1, clarification); RigCheck tests 7/7; live extract → build → cart verified |
| 2026-12-22 | Configure the runtime environment (OpenAI, Stripe test keys + webhook secret, JWT secrets) and prove live extraction and a Stripe test payment. Then audit and redesign the storefront with a distinctive hardware-inspired design system, and fix builder defects: enforce GPU brand requests, budget-share scoring, iGPU filtering for office builds and data cleanup. | Live extract at 92% confidence; Stripe BDT PaymentIntent confirmed → webhook → order paid; bad-price SKUs deactivated; browser + accessibility audit passed |
| 2026-12-22 | Rewrite all storefront copy in a production tone (remove "demo/illustrative" wording), build a complete site footer, clean seeded product descriptions and account names, then deploy the API and web app to Vercel with a real production Stripe webhook and run full production smoke tests. | Vercel `rigbd-api` + `rigbd-web` ready; production login, OpenAI extract, build (৳149,445), cart, Stripe PI → webhook → paid verified; CI green |
| 2026-12-22 | Create a `production` branch and configure both Vercel projects to deploy production from it instead of `main`. Fix the API build so `@rigbd/shared` compiles before the serverless function is bundled, and use `https://rigbd-web.vercel.app/` as the storefront URL. | GitHub `production` branch created; Vercel production branch set to `production`; API build fixed; storefront URL recorded in README |
| 2026-12-23 | Redesign the storefront like a flagship electronics retailer while keeping the solder-mask & silkscreen identity: a category-driven header with mega menu, scoped search suggestions, account/cart with live badge and mobile drawer; a merchandising-driven home page with admin-managed hero banners, live offers and product rails; a product detail page as an interactive brochure (zoom gallery, category spec visualisations, an interactive 3D Spec Bench for GPUs and monitors with RigCheck fit/PSU/PPI meters, full on-page specification sheet, reviews, comparison, related products); a restrained 3D exploded mainboard in the hero; and an `/admin` console where admins manage banners, offers and product approvals. | Shipped to production and `main` (live at https://rigbd-web.vercel.app/): merchandising migration/APIs + seeded banners/offers; chrome header + mega menu/search; merchandised home + 3D board hero; PDP brochure + 3D Spec Bench (GPU/monitor) with RigCheck meters; catalog v2; deep footer; `/admin` console; DB query serialization for Supavisor. `check_ui` on home, catalog and PDPs: 0 issues, 0px overflow, visible focus on all stops; typecheck/lint/build/tests pass |

## Product prompts (shipped in the app)

| Version | File | Purpose | Evaluation |
|---|---|---|---|
| v1 | `apps/api/src/ai/prompts/v1.ts` | OpenAI intent extraction: free-text build request → strict JSON `{budget_bdt, primary_use, preferences, confidence, missing_fields}`; EN/BN/Banglish, numeral normalization, few-shot examples | 30-scenario eval in `docs/ai-evaluation.md` (budget accuracy, use accuracy, preference F1, clarification correctness) |

## Rules for this log

- Keep only core project prompts and the refined wording.
- Record failures and corrections honestly; never include secrets or personal data.
