# Prompts Log — RigBd

GED 1005 deliverable: the core prompts used to build RigBd, plus an
**enhanced prompt library** that turns the owner's short asks into expert-level
reusable prompts. Product-side prompts (the OpenAI intent-extraction prompt
shipped in the app) are versioned in code under `apps/api/src/ai/prompts/` and
listed below.

## How this log works (expert-refine workflow)

Every feature started as a short, informal owner request. Before executing, the
request was refined into a precise expert prompt and then verified against the
live build.

1. **Capture the short ask** — preserve the owner's original wording (quoted in the enhanced prompt library).
2. **Assign the expert role** — e.g. senior full-stack engineer, security engineer, technical SEO lead, design engineer, QA lead.
3. **Add context** — repo layout, live URLs, current scope (single-vendor, deterministic AI boundary, BDT/BD market).
4. **Set goal + scope** — one-sentence objective; explicit in-scope and out-of-scope lists.
5. **Add hard constraints** — single-vendor only; AI extracts intent only; no secrets in tracked files; no republished copy/images; migrations only; docs stay in sync.
6. **Define deliverables** — code, migration, tests, docs (`CHANGELOG`, `PROMPTS`, `ROADMAP`, `README`) and deployment.
7. **Demand evidence** — measurable acceptance criteria and exact verification commands/checks (typecheck, lint, unit tests, build, Playwright, production smoke).
8. **Execute → verify → log** — run the refined prompt, verify the result, then record the outcome honestly (including failures and corrections) in the table below.

### Reusable prompt template

```text
You are a [senior role] working on RigBd, a single-vendor Bangladeshi tech shop
and custom PC builder (Next.js 16 App Router + TypeScript + Tailwind v4,
Express + TypeScript API, Supabase Postgres, Stripe test mode, Vercel).

Context: ... (current state, live URLs, relevant files)
Goal: ... (one sentence)
Scope / non-goals: ... (what to build; what NOT to touch)
Constraints: ... (single-vendor, AI boundary, security, data policy, design tokens)
Deliverables: ... (code, migration, tests, docs, CHANGELOG/PROMPTS/ROADMAP)
Acceptance criteria: ... (observable outcomes, not vibes)
Verification: run pnpm typecheck, pnpm lint, pnpm test, pnpm build plus the
relevant local/production checks; report exact numbers and any failures.
```

## Prompt log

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
| 2026-12-23 | Add Cash on Delivery and Bangladesh-style zone delivery (Inside Dhaka ৳80, Outside Dhaka ৳130), upgrade checkout/orders/order detail to the v2 design, add a downloadable PDF invoice and allow paying a pending online order again from the order page. Fix the bug where cancelled orders kept showing "Confirming your payment with Stripe…", audit the Stripe flow (fail-closed payment mode, webhook verification/try-catch, open PaymentIntent cancel, real refund on cancel, never mark cancelled orders paid) and continue deployment. | DB migration applied; COD lifecycle + zone fees verified (API 16/17 with one test-expectation bug, corrected); online resume + cancel + sync verified 8/8; Playwright flows 9/9 (Pay now panel with Stripe iframe, cancelled order shows "No payment taken"/no confirming banner, checkout v2, order detail, invoice PDF `%PDF`); lint/typecheck/tests/build pass; deployed and prod-verified |
| 2026-12-23 | Audit RigBd against `docs/PROJECT_BLUEPRINT.md` across frontend pages, backend/security, roles and QA. Correct the scope to a single-vendor StarTech-style store (no external sellers): add internal roles `customer/staff/manager/admin`, DB-checked auth, admin-created team accounts, staff fulfilment queue, remove seller surfaces, flat delivery. Fix Build Advisor model support for `gpt-6-luna`, run the real-model eval, make Stripe confirmation immediate and add order status polling, map every blueprint section with a status icon legend, and write `ROADMAP.md` with a StarTech-style Manual PC Builder + Build Advisor v2 plan and prioritized P0/P1/P2 upgrades. | Role migration applied to hosted DB; `gpt-6-luna` extract works; eval 30 scenarios: budget 100% (28/28), use 97% (28/29), BN 100% (5/5); staff/manager/admin/customer console flows verified locally; blueprint + ROADMAP + README/AGENTS/CHANGELOG updated; deployed to production |
| 2026-12-23 | Redesign the storefront like a flagship electronics retailer while keeping the solder-mask & silkscreen identity: a category-driven header with mega menu, scoped search suggestions, account/cart with live badge and mobile drawer; a merchandising-driven home page with admin-managed hero banners, live offers and product rails; a product detail page as an interactive brochure (zoom gallery, category spec visualisations, an interactive 3D Spec Bench for GPUs and monitors with RigCheck fit/PSU/PPI meters, full on-page specification sheet, reviews, comparison, related products); a restrained 3D exploded mainboard in the hero; and an `/admin` console where admins manage banners, offers and product approvals. | Shipped to production and `main` (live at https://rigbd-web.vercel.app/): merchandising migration/APIs + seeded banners/offers; chrome header + mega menu/search; merchandised home + 3D board hero; PDP brochure + 3D Spec Bench (GPU/monitor) with RigCheck meters; catalog v2; deep footer; `/admin` console; DB query serialization for Supavisor. `check_ui` on home, catalog and PDPs: 0 issues, 0px overflow, visible focus on all stops; typecheck/lint/build/tests pass |
| 2026-12-23 | Build the flagship Manual PC Builder + Build Advisor v2 per `ROADMAP.md` §2: structured `checkBuildDetailed` (C1–C12 pass/fail/pending/info + wattage/PSU), `POST /builds/check`, `POST /builds/parts` (server-annotated compatible chooser with spec facets), `POST /builds/manual`, `POST /builds/:id/duplicate`, hardened add-to-cart and swap-options with budget impact; prompt v2 + strict `json_schema` outputs + per-user rate limits + token telemetry + eval v2 (mock gate in CI); `/pc-builder` UI with slot rail, modal chooser, live RigCheck panel, sticky summary, draft persistence across login, save/share/copy link/add-to-cart, `/account/builds`, public build page v2 with visitor remix, PDP "Build around this part" and AI↔manual handoff. | Migration `20261223160000_builder_v2.sql` applied; API suite 39/39; Playwright E2E 46/46; overflow audit 375–1440 px; 46 unit tests in the current suite; real `gpt-6-luna` eval v2 30/30 (budget 100%, use 100%, schema 100% strict JSON, p50 1,548 ms); typecheck/lint/build pass. |
| 2026-12-23 | Upgrade the GitHub repository to production/open-source standard before the next feature: rebuild `README.md` with a brand banner, shields badges, live screenshots, architecture diagram, feature tour, API/roles/env/roadmap docs and AI-evaluation summary (no live passwords); add community files (CONTRIBUTING/SECURITY refresh, CODEOWNERS, Dependabot, issue config, CITATION.cff), package metadata and CI lint/tests; update the GitHub description and topics. Then start the Manual PC Builder + Build Advisor v2 per `ROADMAP.md` §2. | README rebuilt; `docs/assets/banner.jpg` + 5 live screenshots in `docs/screenshots/`; CI now typecheck + lint + test + build; CODEOWNERS, Dependabot, issue config, CITATION.cff added; tracked `__pycache__` removed; repo description/topics updated on GitHub (repo still private). |
| 2026-12-23 | Add Google OAuth 2.0 sign-in and registration for RigBd: "Continue with Google" on `/login` and `/register`, Authorization Code flow server-side (`/api/v1/auth/google/start` + `/callback`) through the web origin so the session cookie stays first-party, signed state + nonce cookie, `email_verified` check, link by verified email, new users created as `customer` with nullable `password_hash`, friendly `?error=google_*` redirects, unit tests, env docs and Vercel env. | Migration `20261223180000_google_oauth.sql` applied; 4 new unit tests (46 total in the current suite); local start/callback plumbing verified via web proxy (302 to Google, state JWT/cookie match, open-redirect neutralised, error paths `google_denied`, `google_state`, `google_failed`, `google_exchange`); redirect URIs registered in Google Cloud Console and real sign-in completed in production (owner's Google account linked); Vercel env set and deployed. |
| 2026-12-23 | Upgrade the catalog into a category-aware, big-site-style filter experience and add a themed toaster: design `GET /api/v1/catalog/facets` (department-scoped brands, per-category spec facets with inclusive range buckets, disjunctive counts, price/rating/availability) and add multi-brand + `spec.<key>` filtering to `GET /api/v1/products`; rebuild the catalog sidebar as a sticky filter panel + mobile slide-over drawer (search, department switch, searchable multi-brand list, spec facet counts, price buckets/custom range, rating, stock/offer, active chips, sort, pagination) with URL-driven state; add Sonner with a custom token-themed toaster (success/error/warning/info accents, dark-mode sync) and use toasts on cart/build/auth actions. Delegate the backend facets API to an agent in parallel while building the UI. | Backend: `apps/api/src/catalog-facets.ts` (+14 unit tests, 46 total), products facets/multi-brand filters + facets route, verified against live catalog data (RAM 110 → DDR5 56; monitors; keyboards). Frontend: `components/catalog/catalog-filters.tsx`, `lib/catalog-filters.ts`, catalog page v3; catalog Playwright E2E (filters, counts, chips, pagination, mobile drawer, Escape, overflow) and toast theme checks (light/dark accents match `--success`/`--destructive`); typecheck, lint, build pass. |
| 2026-12-23 | The repo is public now: audit it, harden exposed credentials, and make the site SEO-optimised. Rotate leaked demo credentials + JWT secrets, remove hardcoded passwords from seed code, enable GitHub security features, upgrade the README badges. Then add `robots.txt` + `sitemap.xml` (all products + departments), category-aware metadata/canonical/OG/Twitter cards, JSON-LD (Organization, WebSite, Product, BreadcrumbList), noindex on private/transactional pages, branded OG cover/logo assets, and verify everything live. | Security: rotated admin/manager/staff/customer passwords + deactivated legacy seller staff + rotated JWT secrets in `.env.local` and Vercel; seed scripts now require `DEMO_*_PASSWORD` env; `.env.example` placeholders; GitHub secret scanning/push protection + Dependabot security updates + private vuln reporting enabled; production security check 15/15. SEO: `lib/seo.ts`, `app/robots.ts`, `app/sitemap.ts` (1,679 unique URLs — fixed 133 pagination duplicates with id tie-breakers), per-page metadata/JSON-LD/OG (1200×630 cover + 512 logo), noindex layouts; production SEO check 27/27. |
| 2026-12-23 | Follow-up after launch review: point product social cards at the branded OG cover instead of hotlinked product photos (unreliable third-party hosts), and resolve the Dependabot advisories in dev tooling rather than deferring them — upgrade Vitest to the patched line, re-run unit tests and CI, and note the change in the changelog. | `openGraph`/`twitter` on product pages now use `/og-cover.jpg` (verified in production); Vitest `3.2.7 → 5.1.2` clears all 6 open Dependabot alerts (2 critical) — `dependabot alerts open: 0`, 46/46 tests pass on Vitest 5, CI green on `production` and `main`. |
| 2026-12-25 | Audit every repository markdown document against the live build; correct anything stale (test counts, OAuth status, roadmap P0 items, blueprint scorecard, AGENTS state/repo map, CONTRIBUTING/SECURITY notes) and add an **Enhanced prompt library** to `docs/PROMPTS.md` that rewrites the owner's short project asks as expert-level reusable prompts with outcomes; then verify the docs are consistent and push. | README, ROADMAP, `docs/PROJECT_BLUEPRINT.md`, AGENTS, CONTRIBUTING, SECURITY, CHANGELOG and `docs/PROMPTS.md` synced; broken prompt-log table fixed; expert-refine workflow + 13-prompt library added; `pnpm typecheck`, lint, 46 tests and build pass; committed and pushed to `production` + `main`. |
| 2026-12-25 | Cut `rigbd-api` serverless invocations: audit why the project is at ~57k/100k Hobby invocations, add a Next Data Cache helper (`apiServerCached`) for public SSR reads, add a lightweight `GET /api/v1/products/sitemap` index so `/sitemap.xml` becomes prerendered hourly ISR instead of 18 API calls per request, send `Cache-Control: public, s-maxage, stale-while-revalidate` on public API GETs, keep auth/404 responses uncached, verify locally, document and deploy. | `○ /sitemap.xml 1h` in build with 1,679 URLs (1,655 products + 20 departments + 4 static); `/products/sitemap` 1,655 unique rows; API stopped after warm → home/catalog/PDP/sitemap still 200 from Data Cache; public routes carry `Cache-Control`, `/cart` 401 + missing product 404 do not; 46/46 tests, typecheck/lint/build pass; deployed and production-verified. |
| 2026-12-25 | Rewrite and upgrade the documentation set as a senior engineer: create `docs/ARCHITECTURE.md`, `docs/DEMO_SCRIPT.md`, `docs/DATA_SOURCES.md`; rebuild `ROADMAP.md`, `docs/PROJECT_BLUEPRINT.md` and `AGENTS.md` to be concise, accurate and jargon-free; align the completion scorecard across README/ROADMAP/blueprint (~85%), update the README docs index, CHANGELOG and this prompt library; verify claims against code and live numbers, then push and deploy. | `ARCHITECTURE.md` (new, as-built), `DEMO_SCRIPT.md` (new, 3-min script), `DATA_SOURCES.md` (new, provenance + policy); `ROADMAP.md` 42 KB → 15 KB, `PROJECT_BLUEPRINT.md` 54 KB → 17 KB, `AGENTS.md` 22 KB → 14 KB; scorecard unified at ~85% weighted / ~77% unweighted; README docs index updated; 15-prompt library; 46/46 tests, typecheck, lint and build pass; committed and pushed. |
| 2026-12-30 | Execute Wave 1 security hardening from the senior audit: nonce CSP + security headers for Next.js without breaking Data Cache/ISR, restrict `next/image` hosts, API request ids + sanitized 5xx errors, verified-purchase review guard + unique index, `ALLOW_DEMO_SEED` guard, CodeQL workflow, production branch protection. Mid-task, `origin/production` was found rewritten (26–28 Dec) with obfuscated build-time code; restore clean `e7a44b2`, purge the 14 compromised Vercel deployments, close PR #15, delete its branch, then verify in a real browser (including Stripe Payment Element), ship through a PR to `production` (required `typecheck-build` check), merge, fast-forward `main`, and smoke-check production. | `apps/web/proxy.ts` + headers in `next.config.ts`; inline theme/JSON-LD nonces via `getNonce()`; `images.remotePatterns` narrowed to 7 retailer hosts + `*.supabase.co`; `apps/api/src/http.ts` + `errorHandler` request ids; `20261230120000_review_integrity.sql` applied (403 `PURCHASE_REQUIRED`, 409 `REVIEW_EXISTS`); `seed`/`seed:team` refuse without `ALLOW_DEMO_SEED=true`; `.github/workflows/codeql.yml`; `production` protected (no force-push/deletion, enforce admins); incident: 14 Vercel deployments deleted, PR #15 closed/branch deleted, clean `e7a44b2` redeployed live, 0 CSP violations across 8 pages × 2 viewports, Stripe Payment Element renders, 50/50 tests, lint/typecheck/build green, sitemap still `○ /sitemap.xml 1h`. |
| 2026-12-30 | Rotate only the JWT secrets (`JWT_SECRET`, `JWT_REFRESH_SECRET`) after the incident review: update `.env.local` and Vercel `rigbd-api` production env, redeploy the API, and verify an old-secret token is rejected while fresh login works. | Secrets rotated (64-char base64url) in `.env.local` and Vercel (updatedAt 30 Dec); API redeployed at `42d6111`; old-secret token → `/auth/session` user null and `/cart` 401; fresh customer login → session email/role correct and `/cart` 200. |
| 2026-12-30 | (PC Builder follow-up) Add support for additional RAM and storage entries in the Manual PC Builder UI, API and RigCheck: Memory and Storage slots accept up to 4 parts each with add/change/remove controls, slot-aware C2/C9 checks, persistence order (`build_items.position`), keyed share URLs, tests, browser verification and docs; ship via PR to protected `production` and sync `main`. | `20261230190000_build_item_positions.sql` applied; `BuildParts.extraRam`/`extraStorage` + `listCategory` helpers; `POST /builds/check\|parts\|manual` accept UUID or ordered UUID[] for ram/storage; `/builds/parts` `mode` + `slotIndex`; PC Builder extra cards + "Add another memory kit/storage drive" + per-slot chooser + keyed `?parts=`; 6 new tests (56/56); browser run 170,048 → 201,348 (+RAM) → 235,848 (+SATA HDD), 10 parts RigCheck passed, saved build positions ram@0/1 storage@0/1, public page lists 10 parts, 375 px overflow 0, 0 CSP violations; deployed via PR #17. |
| 2026-12-30 | Execute Wave 2A commerce completion: `order_events` dated history + internal notes, `return_requests` RMA workflow with `/admin/returns` + customer return form, `refunds` ledger + staff partial refunds (Stripe idempotent partial refunds, COD manual), checkout `Idempotency-Key` replay, failed-payment retry states, single-query order hydration (N+1 removed), Stripe webhook `payment_failed` / `charge.refunded` + `webhook_events` dedupe + timeouts; migration, helpers + unit tests, API + browser verification, docs; ship via PR. | `20261230200000_order_events_refunds_returns.sql` applied; `apps/api/src/order-events.ts`, `orders-helpers.ts` (+7 tests, 63 total); `express-rate-limit` limiters on the new routes (before auth, per client IP: 20 return requests / 10 min, 120 team order actions / min) so CodeQL has no new alerts; `decorateOrders()` fixed-query hydration; checkout idempotency (COD + online replay with resumed PI); returns request → approve → receive → refund; partial → full refund ledger; internal notes hidden from customers; API flow 31/31; browser flow 1280 + 375 px passed with 0 console/CSP issues; production smoke 32/32 after deploy. |
| 2026-12-30 | (README cleanup) Shorten and fix README as a senior expert: keep the front door scannable and accurate while removing duplication and bloat — trim badges, remove the TOC, fold feature tour/roles/API detail into compact tables, drop public pre-launch security notes, and fix stale facts (test counts, Wave 2A status, staff access, admin role scope, next work). | README 453 → 216 lines (~5.8k → ~2.2k words); 5 badges incl. CodeQL; updated to 63 tests / 9 migrations / Wave 2A shipped / Wave 2B+2C next; 76 relative links verified, 0 missing. |

## Product prompts (shipped in the app)

| Version | File | Purpose | Evaluation |
|---|---|---|---|
| v1 | `apps/api/src/ai/prompts/v1.ts` | First intent-extraction prompt: budget/use/target/brands/avoidBrands/formFactor/color/notes/confidence/missingFields in strict JSON; EN/BN/Banglish, numeral normalization, injection rule. Kept for history. | Superseded by v2 |
| v2 | `apps/api/src/ai/prompts/v2.ts` | Current prompt: adds multi-use primary+notes rules, monitor/peripheral exclusion, 5,000–2,000,000 BDT sanity bounds, avoid-brands, form-factor synonyms, Bangla currency variants (দেড় লক্ষ, আড়াই লক্ষ), display-target normalization, stronger injection resistance; used with strict `json_schema` outputs (fallback `json_object`) + Zod. | 30/30 scenarios in `docs/ai-evaluation.md`: budget 100%, use 100%, brand P/R/F1 100%, clarify 100%, BN/Banglish 100%, schema 100% `json_schema`, p50 1,548 ms / p95 3,110 ms, avg 2,055 tokens |

## Enhanced prompt library (short asks → expert-refined prompts)

The owner's requests were usually one line. Each entry below keeps the short
ask for the record, then shows the **expert-refined prompt** that was actually
executed (role, context, constraints, deliverables, acceptance criteria,
verification) and the outcome that proves it. Use these as reusable templates
for the next feature.

### 1. Project foundation — RigBd (GED 1005 + portfolio)

**Short ask (owner):** "Build RigBd for GED 1005 — a Bangladeshi tech shop and custom PC builder, production-grade."

**Expert-refined prompt:**

```text
You are a senior full-stack product engineer and technical lead. Design and build
RigBd, a production-grade single-vendor Bangladeshi tech shop and custom PC
builder for GED 1005 (AI Literacy & Prompt Engineering) that also stands as a
portfolio piece.

Stack: pnpm monorepo — Next.js (App Router) + TypeScript + Tailwind in apps/web,
Express + TypeScript in apps/api, shared Zod contracts in packages/shared,
Supabase Postgres (hosted; SQL migrations only), Stripe test mode, Vercel
deploys from a production branch.

Product scope: curated no-gap catalog of real products with verified specs and
no republished retailer copy or images; accounts, catalog, cart, checkout,
orders, reviews, staff/admin operations, and two PC-building paths — AI Build
Advisor and Manual PC Builder.

AI boundary (hard rule): the LLM performs exactly one step — structured intent
extraction from English/Bangla/Banglish free text into strict JSON. Part
selection, pricing, stock and compatibility are deterministic code; the model
never chooses products or writes to the database.

Deliverables: working web + API, migrations, seed pipeline, CI
(typecheck → lint → test → build), README, blueprint, ROADMAP, CHANGELOG,
SECURITY, CONTRIBUTING, AGENTS.md, docs/PROMPTS.md and an evaluation report.

Acceptance criteria: every phase verified locally and in production (smoke +
Playwright), CI green, zero secrets committed. Report exact commands and
results, including any failures and corrections.
```

**Outcome:** live at <https://rigbd-web.vercel.app/>; 2,323 candidates → 1,660 no-gap SKUs → **1,655 active products across 20 departments**; monorepo, migrations, CI and docs shipped; AI scope limited to intent extraction with a 30-scenario eval.

### 2. Single-vendor correction, roles & team operations

**Short ask (owner):** "Make it single-vendor like StarTech — no external sellers. Add staff/manager/admin roles, team management and a fulfilment queue."

**Expert-refined prompt:**

```text
You are a senior backend engineer and product architect. RigBd must be a
single-vendor store (like StarTech.com.bd): one company, RigBd, sells and ships
all inventory. Remove every external-seller surface and replace the role model.

Scope:
- Roles become customer | staff | manager | admin. Map legacy sellers to staff.
- requireAuth reloads role + is_active from the database on every request, so
  demotions and deactivation take effect immediately.
- Admin-only Team & roles at /admin/users: create staff/manager/admin, change
  role, reset password, deactivate. Guard against self-demotion and removing the
  last active admin.
- Staff see the fulfilment queue (/admin/orders) only; managers get dashboard,
  products, offers, banners, orders; admins get everything.
- Fulfilment queue: valid transitions placed → confirmed → packed → shipped
  (tracking required) → out_for_delivery → delivered, cancel restocks, COD
  auto-marked paid on delivery.
- Remove seller links/pages ("Sell on RigBd", seller apply/orders); redirect
  /seller/* and /admin/sellers; flat zone delivery replaces per-seller fees.
- Deliver a SQL migration, API routes with Zod validation, UI, tests, and docs.

Non-goals: no marketplace payouts, no external shop pages, no multi-seller
sub-orders. Verify role guards end-to-end (customer/staff/manager/admin) and
that a deactivated user gets 401 on the next request. Report evidence.
```

**Outcome:** migration `20261223120000_single_vendor_roles.sql` applied to hosted DB; `/admin/users` + `/admin/orders` fulfilment queue live; removed seller surfaces; deactivated accounts rejected on next call; roles verified locally and in production.

### 3. Bangladesh-ready commerce — zones, COD, invoices & Stripe hardening

**Short ask (owner):** "Delivery ৳80 inside Dhaka, ৳130 outside; add Cash on Delivery, a PDF invoice, better checkout/orders UI; fix the Stripe bugs."

**Expert-refined prompt:**

```text
You are a senior full-stack payments engineer. Upgrade RigBd checkout and
orders for Bangladesh:

- Delivery zones: Inside Dhaka ৳80, Outside Dhaka ৳130; persist the zone on the
  order; allow choosing it in cart/checkout or inferring it from the district.
- Cash on Delivery: default method; orders start unpaid with provider "cod",
  skip PaymentIntent, and become paid automatically on delivery.
- Rebuild checkout, orders list and order detail in the v2 design (accessible
  form, saved/new address, labelled fields, district select, delivery-area
  radios, sticky summary, filter tabs, step timeline, courier card, cancel
  confirmation, skeletons/empty/error states).
- Add GET /orders/:id/invoice: A4 PDF (pdf-lib, BDT amounts) for owner or team.
- Allow paying an unpaid online order again from the order page, reusing the
  existing PaymentIntent where possible and creating a new one otherwise.
- Fix Stripe defects and harden the flow: cancelled orders must never show
  "Confirming your payment"; fail closed in production if PAYMENT_PROVIDER is
  missing; verify webhook signature + order ref/amount/currency with try/catch;
  cancel the open PaymentIntent on cancel; issue a real Stripe refund when a
  paid order is cancelled and abort cancellation if the refund fails; reconcile
  immediately after return with short polling; never mark cancelled orders paid.

Deliverables: SQL migration, API + UI changes, unit/integration checks,
Playwright flows, updated docs. Verify COD lifecycle (inside + outside Dhaka),
online resume/cancel/sync, invoice with %PDF and auth. Report results.
```

**Outcome:** zone delivery + COD lifecycle live; checkout/orders/order-detail v2; PDF invoice endpoint; Pay-now retry; fail-closed production mode + signed webhook checks + real refund/cancel; Playwright flows 9/9; deployed and prod-verified.

### 4. Storefront redesign v2 — "solder-mask & silkscreen", 3D & admin console

**Short ask (owner):** "Redesign the storefront like a flagship electronics retailer but keep our own style — premium home, catalog, product pages and an admin console."

**Expert-refined prompt:**

```text
You are a senior design engineer and front-end architect. Redesign RigBd as a
flagship electronics retailer while keeping its own "solder-mask & silkscreen"
identity (cool silkscreen canvas, board-green bands, copper actions, Rajdhani
numerals, PCB motifs, persistent light/dark theme, reduced-motion support).

Build:
- Category-driven chrome header with mega menu, scoped search suggestions,
  account menu, live cart badge and mobile drawer/search overlay.
- Merchandising-driven home: admin-managed hero banners, department grid,
  offers rail, Build Advisor band, product tabs, promos, brands, FAQ, and a
  restrained 3D exploded mainboard in the hero.
- Product page as an interactive brochure: zoom gallery, key-spec tiles,
  category spec visualisations, interactive 3D Spec Bench for GPUs and monitors
  with RigCheck fit/PSU/PPI meters, grouped spec sheet (collapsible/copy/print),
  filterable reviews, compare table, related and recently viewed.
- Catalog v2 layout; deep footer; /admin console where admins manage banners,
  offers, product approval and orders.
- New tables/APIs via SQL migration; seed launch banners/offers idempotently.

Constraints: reuse the design tokens and UI primitives; responsive 375–1440 px;
keyboard + focus-visible + prefers-reduced-motion; no third-party copy/images.
Verify with UI audits (0 overflow, visible focus) plus typecheck/lint/build and
production deploy.
```

**Outcome:** v2 design system live; chrome header + mega menu + scoped suggestions; 3D hero; PDP brochure + 3D Spec Bench; catalog v2/v3; deep footer; `/admin` console with banners/offers/products/orders; DB query serialization for Supavisor; `check_ui` 0 issues / 0 px overflow on home, catalog and PDPs.

### 5. Flagship Manual PC Builder + Build Advisor v2

**Short ask (owner):** "Users should be able to pick parts manually like StarTech's PC builder, with compatibility checks — and make the Build Advisor smarter too."

**Expert-refined prompt:**

```text
You are a senior product engineer + AI engineer. Ship the flagship builder
per ROADMAP §2 while keeping one compatibility engine.

Backend:
- Structured RigCheck: checkBuildDetailed(parts, opts) returns per-rule checks
  (C1–C12: pass/fail/pending/info + message + categories), missing required
  categories, estimatedWattage and recommendedPsuW. validateBuild becomes a
  thin wrapper. Add candidateCompatibility + describePart.
- POST /builds/check (auth optional), POST /builds/parts (server-annotated
  compatible chooser with spec facets, search, brand, sort, pagination,
  compatibleOnly default), POST /builds/manual (auth required; re-validate;
  store source='manual'), POST /builds/:id/duplicate.
- Harden add-to-cart (re-validate visibility/stock/reject inactive/out of
  stock) and swap-options (images, price delta, budget impact, why compatible).
- Migration: builds.source, builds.pinned_product_id, ai_runs.user_id.

Build Advisor v2:
- Prompt v2 with strict json_schema outputs (fallback json_object + Zod),
  multi-use primary+notes, peripherals exclusion, budget sanity bounds,
  avoid-brands, Bangla/Banglish currency variants, injection resistance.
- Per-user extract rate limits (10/10 min, 60/day), 25 s provider timeout,
  token/latency telemetry in ai_runs, server-side model/prompt attribution,
  no raw model names in buyer UI.
- eval v2: latency p50/p95, tokens, budget/use/brand P/R/F1, clarify, BN,
  schema validity; keep a mock eval gate in CI; record results in docs.

Frontend:
- /pc-builder: 8 slots with required/optional rules per use case, filterable
  part chooser (category spec facets, search, brand, sort, pagination,
  "Compatible only" ON by default), server-annotated candidates with a reason
  when blocked and "Why it fits"; live C1–C12 RigCheck panel; estimated load
  watts (CPU+GPU TDP × 1.4), PSU target, budget gauge, save/share/copy
  link/add-all-to-cart; drafts in localStorage + ?parts= that survive sign-in;
  /account/builds (rename/public/private/duplicate/delete/remix); public
  /build/[slug] v2 with visitor remix; PDP "Build around this part" pin and
  AI↔manual handoff.

Acceptance: API suite 39/39, Playwright E2E 46/46, overflow audit 375–1440 px,
real gpt-6-luna eval 30/30, typecheck/lint/build pass. Report honestly.
```

**Outcome:** `/pc-builder`, `/account/builds`, `/build/[slug]` v2 and Build Advisor v2 live; migration `20261223160000_builder_v2.sql` applied; API 39/39, Playwright 46/46, real eval 30/30 (budget/use/brand/clarify/BN/schema 100%, p50 1,548 ms / p95 3,110 ms, 2,055 tokens avg); RigCheck/builder unit tests 27.

### 6. Catalog v3 — category-aware facet filters

**Short ask (owner):** "Catalog filters must be category-aware with best-in-class UX."

**Expert-refined prompt:**

```text
You are a senior full-stack engineer + UX designer. Rebuild catalog filtering
so every department exposes only the facets that make sense for it, with
big-site-grade usability.

Backend:
- GET /api/v1/catalog/facets: for the current query + category return
  department-scoped brands, category-specific spec facets with inclusive range
  buckets and live counts, price buckets, rating and availability/offer facets.
  Counts are disjunctive (computed with all other filters applied).
- Extend GET /api/v1/products with multi-brand (brand=a,b) and clean spec
  filters (spec.<key>=v1,v2) using a safe per-category allowlist.
- Add unit tests for facet parsing, matching and count logic.

Frontend:
- Catalog v3: department mastheads, sibling rail, sticky desktop sidebar and
  mobile slide-over drawer; in-results search; department switcher; searchable
  multi-select brand list scoped to the department; spec facet counts
  (socket, cores, TDP, memory type, capacity, speed, VRAM, length, wattage,
  efficiency, supported sockets, screen size, resolution, refresh rate);
  price buckets + custom range; rating; stock/offer toggles; active chips; sort;
  pagination. URL-driven state (shareable + back/forward safe).

Constraints: API contract must stay backward compatible; no client-side
facet guessing; keyboard + Escape + focus management in the drawer; no
overflow at 375 px or 1280 px; loading/empty/error states.

Acceptance: paste backend/frontend unit counts, Playwright catalog checks
(filters, counts, chips, pagination, mobile drawer, Escape), and live data
verification (e.g. RAM brands/days). Report evidence.
```

**Outcome:** facets API + `catalog-facets.ts` (+14 tests → 46 total); RAM shows 19 RAM brands with DDR5/DDR4/DDR3 counts; monitors by size/resolution/refresh; multi-brand + `spec.<key>` filtering live; sticky sidebar + mobile drawer; catalog Playwright E2E (37 checks) verified locally; deployed.

### 7. Sonner toasts themed to RigBd tokens

**Short ask (owner):** "Add proper toasts with Sonner that match our light and dark theme."

**Expert-refined prompt:**

```text
You are a senior front-end design engineer. Add toast notifications with Sonner
across RigBd's shopping, builder and auth actions.

Requirements:
- Install sonner and build a single client Toaster mounted once in the app
  layout; sync its theme with the existing light/dark switch (no flash).
- Style success, error, warning and info variants so their accents use the
  existing --success / --destructive / warning tokens in both themes plus the
  design's surfaces, borders, radius and typography. No default Sonner colours.
- Use toasts for add-to-cart, save/share/duplicate/copy build, build add-all,
  auth errors/success and admin mutations where inline notices are not already
  required; never double-report the same error inline and as a toast.
- Toasts must have accessible roles, close button, sensible duration, and
  stack without covering sticky bars on 375 px.
- Keep existing inline empty/loading/error states; toasts are additive.

Verify visually in light and dark (computed accent colours match tokens), run
typecheck/lint/build and a Playwright check.
```

**Outcome:** `sonner` 2.0.8 with a custom token-themed Toaster; accents match `--success`/`--destructive` in light and dark; wired to cart/build/auth actions; toast visual + Playwright checks passed; deployed.

### 8. Google OAuth sign-in & registration

**Short ask (owner):** "Add Continue with Google on login and register."

**Expert-refined prompt:**

```text
You are a senior backend/security engineer. Add Google OAuth 2.0 sign-in and
registration to RigBd without weakening the existing session model.

Requirements:
- "Continue with Google" on /login and /register. Use the server-side
  Authorization Code flow through the web origin
  (/api/v1/auth/google/start → Google → /api/v1/auth/google/callback) so the
  httpOnly session cookie stays first-party like password login.
- Signed state JWT (10-minute TTL) + httpOnly nonce cookie
  (rigbd_oauth_state, SameSite=Lax, path /api/v1/auth/google); validate state
  and nonce; keep open-redirect protection on ?next.
- Scopes only openid email profile. Server-side code exchange + userinfo;
  require email_verified.
- Account linking: match by google_id first, then lower(email). A new verified
  email creates a customer with password_hash = null and google_id set;
  conflicting google links and deactivated accounts are rejected.
- Friendly redirects to /login?error=google_denied|google_state|google_failed|
  google_exchange|google_conflict|google_unverified|google_disabled; show
  google_unavailable when credentials are not configured.
- Migration adds nullable google_id with a unique index. Add unit tests for
  state/redirect/error helpers, env docs, Vercel env, and register the redirect
  URIs. Verify the callback error paths and the start redirect on production.

Constraints: no client-side Google token flow, no extra scopes, no password
required for OAuth-only users, and password login stays unchanged.
```

**Outcome:** migration `20261223180000_google_oauth.sql` applied; 4 OAuth helper tests (46 total); state JWT/cookie match, open-redirect neutralised, callback error paths verified; login/register redesigned with Google buttons + error banner, tested at 1280/375 px; redirect URIs registered; real production sign-in completed (owner's Google account linked via `google_id`).

### 9. Public-repo security hardening

**Short ask (owner):** "The repo is public now — audit it and fix any leaked credentials."

**Expert-refined prompt:**

```text
You are a senior application security engineer. The repository Atik203/rigbd is
now public. Treat every previously-published credential as compromised and
harden the repo without breaking production.

Immediate incident response:
- Identify exposed secrets in tracked files and git history (demo passwords in
  .env.example, seed scripts, ROADMAP/README; service keys; JWT secrets).
- Rotate production credentials for admin@rigbd.demo, manager@rigbd.demo,
  staff@rigbd.demo and customer@rigbd.demo to unique random values; store them
  only in gitignored .env.local and update Vercel env where required.
- Deactivate legacy seller1..4@rigbd.demo accounts with random passwords.
- Rotate JWT_SECRET and JWT_REFRESH_SECRET in .env.local and Vercel production;
  redeploy the API so old session cookies are rejected.

Code hardening:
- Seed scripts read DEMO_*_PASSWORD from env and refuse missing/short values;
  legacy seller accounts are seeded inactive; .env.example holds placeholders
  only; remove live passwords from docs.
- Scan git history for any .env.local or real keys; confirm none were committed.

GitHub & docs:
- Enable secret scanning + push protection, Dependabot alerts + automated
  security updates, private vulnerability reporting; verify community health;
  update SECURITY.md handling policy and README badges (live CI + stars).

Verification (production): old published passwords return 401 for every
account; new rotated credentials sign in with the right roles; sessions prove
the API is signing with the rotated JWT secret; admin-only endpoint returns 200
for admin and 403 for staff; Google OAuth start still redirects with a state
signed by the new secret. Report 15/15 checks. Never print secrets in the final
message except where the owner explicitly needs the new demo logins.
```

**Outcome:** all four demo passwords rotated + JWT secrets rotated in production; legacy staff inactive; old passwords return 401 and new ones work; security check **15/15**; env-driven seeds with placeholder `.env.example`; secret scanning + push protection, Dependabot security updates, private vulnerability reporting enabled; 6 Dependabot alerts cleared by Vitest 3.2.7 → 5.1.2 (`alerts open: 0`); history scan clean.

### 10. Technical SEO (@seo) + push & deploy

**Short ask (owner):** "robots.txt/sitemap.xml did you added and make seo optimized @seo the site if not do and push and deploy"

**Expert-refined prompt:**

```text
You are a technical SEO lead and Next.js engineer. Make RigBd fully
discoverable on search and social, then ship it.

Crawling:
- app/robots.ts serves /robots.txt: allow /, disallow /admin, /admin/, /api/,
  /account/, /cart, /checkout, /orders, /login, /register, /seller/; include
  sitemap + host.
- app/sitemap.ts serves /sitemap.xml: home, catalog, /pc-builder,
  /build-advisor, 20 department URLs (/catalog?category=...), and every product
  URL with lastModified. Use hourly ISR and a graceful fallback if the API is
  unreachable at build time. Keep pagination deterministic — fix any unstable
  product ordering with id tie-breakers so every SKU appears exactly once.

Metadata:
- Shared lib/seo.ts: SITE_URL (https://rigbd-web.vercel.app, overridable via
  NEXT_PUBLIC_SITE_URL), absoluteUrl, OG/Twitter helpers, JSON-LD builders and
  safe JSON serialisation. Root: metadataBase, title template, default
  description/keywords, OG/Twitter defaults, robots directives, optional
  Search Console verification env.
- Per page: home canonical "/", catalog generateMetadata with category-specific
  titles/descriptions/canonical, product title/description with price + stock,
  keywords, canonical, OG/Twitter using a branded /og-cover.jpg (1200×630,
  never hotlinked photos); pc-builder/build-advisor metadata; shared builds
  indexable + canonical only when public, noindex when private.
- Add noindex,nofollow layouts for /login, /register, /cart, /checkout, /orders
  (account/private pages stay noindex). Disable x-powered-by.

Structured data:
- Home: Organization + WebSite with SearchAction.
- Product: Product with BDT offer, availability, itemCondition, SKU, seller,
  absolute images, aggregateRating + 4-level BreadcrumbList.
- Catalog + shared builds: BreadcrumbList. Everything must parse as JSON.

Deliver branded og-cover.jpg (1200×630) + logo.png (512×512). Verify locally
and after deploy in production: robots 200 text, a sitemap containing every
active product exactly once (4 static + 20 departments + 1,655 products =
1,679 URLs), all JSON-LD parsing, canonical/OG/Twitter, noindex on private
pages and no x-powered-by header. Commit, push production + main, wait for CI
+ Vercel, then report.
```

**Outcome:** `/robots.txt` 200; `/sitemap.xml` **1,679 unique URLs** (4 static + 20 departments + 1,655 products) after fixing 133 pagination duplicates with `p.id` tie-breakers; metadata + JSON-LD + branded OG/logo live; noindex layouts; production SEO check **27/27**; product cards use branded OG cover; CI green on `production` and `main`.

### 11. Open-source README & GitHub presence

**Short ask (owner):** "Upgrade README and the GitHub repo like a standout open-source project."

**Expert-refined prompt:**

```text
You are a developer-relations engineer and technical writer. Upgrade RigBd's
GitHub presence so a recruiter, instructor or contributor immediately sees a
serious, well-run project.

Requirements:
- README: brand banner, shields badges (live CI on the production branch,
  license, PRs welcome, GitHub stars, stack), a one-line pitch, live links,
  feature tour (builders, catalog, commerce, roles, SEO, OAuth), live
  screenshots in docs/screenshots/, mermaid architecture diagram, tech-stack
  table, repository layout, getting-started, env table, demo accounts (never
  publish passwords — point to placeholders + .env.local), API overview, AI
  evaluation summary, quality & testing, deployment, roadmap and docs index,
  data/licensing policy.
- Community files: CODEOWNERS, Dependabot (weekly npm with minor/patch group,
  ignore semver-major; monthly actions), issue templates + config, PR template,
  CITATION.cff, refreshed CONTRIBUTING/SECURITY, MIT license, CODE_OF_CONDUCT.
- GitHub metadata: description, homepage URL, topics, discussions enabled;
  verify community health 100% and badge URLs return 200.

Constraints: no secrets or personal data in any file or screenshot; screenshots
must be captured from the live site. Keep the docs accurate (counts, routes,
commands) and report checks.
```

**Outcome:** community files, banner, 7 live screenshots, mermaid architecture, badges + docs index in README; GitHub description/homepage/20 topics/discussions set; community health **100%**; CI badge 200.

### 12. Release gate — push, deploy and verify production

**Short ask (owner):** "Push and deploy, then check production."

**Expert-refined prompt:**

```text
You are the release manager. Cut a production release of RigBd.

1. Pre-flight: confirm git status is clean; run pnpm typecheck, pnpm lint,
   pnpm test (expect 46/46), pnpm build. Record results.
2. Commit in focused chunks with Conventional Commit messages (api / web /
   docs / deps). Push to origin production, then push production:main and keep
   local main synced.
3. Wait for GitHub Actions CI on both branches and Vercel production
   deployments of rigbd-web and rigbd-api to become Ready. If CI fails, fix and
   re-run rather than bypassing.
4. Production smoke:
   - storefront home, catalog (+ filters), GPU/monitor/laptop PDPs, 404,
     Build Advisor, login/register, cart → checkout, admin console, staff
     fulfilment, auth redirects, API health;
   - SEO: robots.txt 200, sitemap 1,679 unique URLs, JSON-LD parses, canonical,
     OG/Twitter, noindex on private pages, no x-powered-by;
   - security: old published passwords 401, rotated credentials 200 with correct
     roles, session signed by the current JWT secret, admin 200 / staff 403 on
     admin endpoints, Google OAuth start redirects with a valid state;
   - report exact pass/fail counts (e.g. SEO 27/27, security 15/15).
5. Report deployed commit SHA, CI + Vercel status, anything still pending
   (Search Console submission, image licensing). Never report success without
   evidence; never print secrets.
```

**Outcome:** release verified repeatedly through 23–25 Dec: CI green on `production` and `main`; Vercel `rigbd-web` + `rigbd-api` Ready; security 15/15, SEO 27/27, smoke 27/27; `dependabot alerts open: 0`; working tree clean.

### 13. Roadmap status audit, markdown sync & enhanced prompt library

**Short ask (owner):** "how much completed according to roadmap? are README, ROADMAP, prompt.md etc all markdowns updated? if not update and add some good project related prompts that I told in short way, enhanced them as expert."

**Expert-refined prompt:**

```text
You are a technical program manager and documentation lead. Audit the RigBd
repository's markdown documentation against the actual live build and bring
every doc into agreement.

Scope:
- Read ROADMAP.md, docs/PROJECT_BLUEPRINT.md, README.md, AGENTS.md,
  CONTRIBUTING.md, SECURITY.md, CHANGELOG.md, docs/PROMPTS.md,
  docs/ai-evaluation.md, .github docs and research indexes. Identify stale
  claims: test counts, OAuth status, Search Console / robots / sitemap gaps,
  P0 items already completed, scorecard rows, repo map, commands, roles.
- Do not invent progress: verify against the codebase and live production
  (routes, tests, migrations, CI). Where work is partial, say exactly what is
  done vs remaining.
- Fix every stale claim while keeping the reported completion percentage
  consistent across README, ROADMAP and the blueprint scorecard.
- In docs/PROMPTS.md: repair formatting, add the expert-refine workflow with a
  reusable prompt template (role, context, goal, scope, constraints,
  deliverables, acceptance criteria, verification), and build an **Enhanced
  prompt library**: for each short project ask from the owner, keep the short
  quote, write the expert-refined version that was actually executed, and state
  the verified outcome. Keep the chronological prompt log and shipped product
  prompts intact; never include secrets or live passwords.
- Add a CHANGELOG entry for the docs sync, then run typecheck/lint/tests/build
  and push to production + main. Report the completion percentage breakdown
  (by area and by sprint) and what remains.
```

**Outcome:** stale counts/statuses corrected across README, ROADMAP, blueprint, AGENTS, CONTRIBUTING, SECURITY and CHANGELOG; `docs/PROMPTS.md` restructured with the workflow + 13 expert-refined prompts; docs state the roadmap is **~83%** overall at that point (now **~85%** after the documentation overhaul below; sprint 0/1 done, sprint 4 partial, sprints 2/3/5 mostly open); verified and pushed.

### 14. Serverless invocation / cost optimization (why 57k of 100k?)

**Short ask (owner):** "Why is rigbd-api almost 57k invocations out of my 100k/month Hobby limit? Fix it and push deploy."

**Expert-refined prompt:**

```text
You are a senior platform + Next.js performance engineer. rigbd-api (Vercel
serverless function, project prj_QAnOU1C5IhBXSS4EvWMoynb0MTVv, region sin1) has
used ~57k of the 100k monthly Function Invocations allowance. Diagnose the
cause with evidence, reduce invocations without changing user-visible behaviour,
then ship and verify in production.

Investigate (read-only first):
- Measure API fan-out per page render in apps/web: apiServer uses
  cache: "no-store"; getHeaderData calls cookies() so pages are dynamic.
  Count calls in app/page.tsx (8), catalog (products/facets/categories),
  product page (detail + category pool + generateMetadata), and header chrome.
- Check whether /sitemap.xml is static/ISR or dynamic: inspect
  .next/prerender-manifest.json and the build route table; app/sitemap.ts pages
  /products 17 times + categories (18 calls) per execution.
- Check Vercel deployment history for preview builds triggered by main or
  Dependabot; disable preview deployments on both projects if present
  (previewDeploymentsDisabled: true), since only `production` should deploy.
- Note plan limits honestly: the 30-day usage/observability API is Pro-only on
  Hobby; use last-30-minute telemetry + code + deployment data.

Implement:
1. lib/api.ts: keep apiServer() as no-store for user-specific reads (session,
   cart, orders, private builds, admin); add apiServerCached(path, { revalidate,
   tags }) using fetch next: { revalidate } for public content.
2. Apply apiServerCached: home (merch/home 60s, categories/brands 300s, rails
   60s), catalog (products 60s, facets 60s, categories 300s), product detail
   60s + pool 120s + metadata, header categories 300s/banners 60s.
3. API: add GET /api/v1/products/sitemap (active+approved: slug, coalesce(
   updated_at, created_at); ordered created_at desc, id asc; registered BEFORE
   /products/:slug) returning { products }.
4. API: add cachePublic(res, sMaxAge, swr) setting Cache-Control: public,
   max-age=0, s-maxage=…, stale-while-revalidate=… on public GETs only:
   categories/brands 300s, products/facets/product detail/home merch/banners
   60s, search suggest 30s, sitemap index 600s. Never on auth/cart/orders or
   404/error responses.
5. app/sitemap.ts: use apiServerCached + /products/sitemap + categories, keep
   revalidate = 3600 and graceful fallback; it must prerender as static ISR with
   all 1,679 URLs.
6. Update README, ROADMAP, docs/PROJECT_BLUEPRINT.md, AGENTS.md, CHANGELOG.md
   and docs/PROMPTS.md.

Acceptance / verification:
- Build output shows `○ /sitemap.xml` with 1h revalidate and 1,679 <loc> rows.
- GET /products/sitemap returns 1,655 unique slugs with Cache-Control; public
  routes carry cache headers; /cart 401 and missing-product 404 do not.
- Warm home, catalog RAM and a PDP, then stop the API: all three plus sitemap
  still return 200 from Data Cache / ISR.
- pnpm typecheck, lint, 46/46 tests, pnpm build pass; CI green on production
  and main; only production-branch Vercel deployments created; production SEO
  and smoke checks still pass. Report numbers and remaining opportunities
  (collapse home fan-out into one endpoint, admin N+1 queries).
```

**Outcome:** sitemap changed from dynamic (18 API calls/request) to static hourly ISR backed by one lightweight `/products/sitemap` query (1,655 slugs) + cached categories; `apiServerCached` Data Cache applied to home, catalog, product pages and header chrome; public API GETs send s-maxage + stale-while-revalidate headers; local build shows `○ /sitemap.xml` 1h with 1,679 URLs; API-down warm-cache test returned 200 for home/catalog/PDP/sitemap; typecheck, lint, 46 tests and build pass; deployed to `production` and verified (only production-branch deployments created); cache check 19/19, SEO 27/27, security 15/15 on production.

### 15. Documentation overhaul as a senior engineer

**Short ask (owner):** "enhanced the blueprint, roadmap, architecture etc. markdowns, AGENTS.md as Senior Expert; fill the gaps, some are too big — upgrade these markdowns accordingly and remove unnecessary jargon."

**Expert-refined prompt:**

```text
You are a principal engineer and technical writer. Rewrite RigBd's documentation
so a new senior engineer, instructor or maintainer can understand the live
system in minutes and trust every number in it.

Context: RigBd is live (rigbd-web.vercel.app), repo is public. Current docs:
README.md, ROADMAP.md, docs/PROJECT_BLUEPRINT.md, AGENTS.md, docs/PROMPTS.md,
docs/ai-evaluation.md, CHANGELOG.md, CONTRIBUTING.md, SECURITY.md. Known gaps:
no docs/ARCHITECTURE.md, no docs/DEMO_SCRIPT.md, no docs/DATA_SOURCES.md;
ROADMAP and blueprint have grown into planning-heavy, repetitive prose with
jargon and stale notes; AGENTS.md duplicates explanations.

Do:
1. Create docs/ARCHITECTURE.md — as-built components, request flows (auth +
   Google OAuth, catalog/facets, Build Advisor + RigCheck, manual builder,
   checkout/payments, fulfilment), caching layers and TTLs, security model,
   failure modes, deployment, key decisions.
2. Create docs/DEMO_SCRIPT.md (3-minute demo, 5-minute extension, Q&A notes,
   fallbacks; never print passwords) and docs/DATA_SOURCES.md (catalog
   provenance 2,323 → 2,194 → 1,660 → 1,655, spec verification rules, prices,
   image licensing status, personal data, re-import steps, open items).
3. Rewrite ROADMAP.md as a concise status + prioritized backlog (one
   scorecard, shipped milestones, P0/P1/P2 tables, sprint overview, watch
   items, definition of done) — remove the old target-spec prose now that the
   builders shipped.
4. Rewrite docs/PROJECT_BLUEPRINT.md as product definition, roles, requirements
   matrix, AI boundary + eval, architecture summary linking ARCHITECTURE,
   data/responsible AI, GED 1005 rubric mapping, verification, scorecard, risks.
5. Rewrite AGENTS.md as a practical operating guide: mission, current state,
   hard rules, stack/repo map, commands, architecture invariants (AI boundary,
   DB pooler, caching rules, SEO rules, deploy rules), where-to-change table,
   prompt workflow, release checklist, context economy.
6. Align completion numbers everywhere (weighted ~85%, unweighted ~77%),
   update README (docs index, architecture pointer, roadmap rows, mermaid
   region label), CONTRIBUTING, CHANGELOG and docs/PROMPTS.md (log row + this
   prompt as entry 15).
7. Keep facts verified against code and production numbers (46 tests, eval
   30/30, SEO 27/27, security 15/15, cache 19/19, sitemap 1,679 static ISR).
8. Check markdown links, run typecheck/lint/tests/build (docs-only changes
   still verified), commit in focused chunks, push production + production:main,
   confirm CI green and only production-branch Vercel deployments.

Tone: plain, specific, senior-engineer writing. Short sentences. Tables over
essays. No marketing filler, no undefined acronyms, no duplicated history, no
invented status. Report what changed and the evidence.
```

**Outcome:** `docs/ARCHITECTURE.md` (new), `docs/DEMO_SCRIPT.md` (new), `docs/DATA_SOURCES.md` (new); `ROADMAP.md` cut from ~42 KB to ~15 KB, `docs/PROJECT_BLUEPRINT.md` from ~54 KB to ~17 KB, `AGENTS.md` from ~22 KB to ~14 KB; one scorecard (~85% weighted, ~77% unweighted) shared by README, ROADMAP and blueprint; README docs index and architecture pointer updated; prompt library now 15 entries; markdown links and stale-claim checks clean; tests, typecheck, lint and build pass; pushed to `production` + `main`, CI green, production deployments verified.

### 16. Security hardening - Wave 1 (frontend, backend, supply chain)

**Short ask (owner):** "As Senior Frontend and Backend Full Stack engineer and security engineer can you check based on our blueprint and roadmap what remains? we need to do? Design, etc?" - then: "Yes do the wave 1 ... and then push."

**Expert-refined prompt:**

```text
You are a senior full-stack and application security engineer working on
RigBd (Next.js 16 web on Vercel, Express API on Vercel sin1, hosted Supabase,
Stripe test mode). Execute Wave 1 from the verified gap audit, keeping the
existing caching, ISR and auth behaviour intact.

1. Web security headers without breaking caching:
   - Add a per-request nonce Content-Security-Policy using the Next 16 proxy
     convention (apps/web/proxy.ts): nonce + 'strict-dynamic' scripts, Stripe.js
     allowed for checkout, frame/connect Stripe, frame-ancestors 'none',
     object-src 'none', base-uri 'self', upgrade-insecure-requests in prod only.
     Exclude /api, _next/*, robots.txt, sitemap.xml and static files from the
     matcher; keep /sitemap.xml static hourly ISR.
   - Globally set X-Content-Type-Options: nosniff, X-Frame-Options: DENY,
     Referrer-Policy: strict-origin-when-cross-origin, a valid Permissions-Policy
     (camera, microphone, geolocation only).
   - Pass the nonce to the inline theme bootstrap in app/layout.tsx and to every
     JSON-LD script via a small lib/server/nonce.ts helper.
2. Restrict next/image remotePatterns from "**" to the 7 catalog image hosts
   (www.startech.com.bd, gadgetnovabd.com, www.techlandbd.com, www.ryans.com,
   vibegaming.com.bd, techdiversitybd.com, ggezgadgets.com) + *.supabase.co.
3. API error boundary:
   - Generate a UUID per request, echo x-request-id, expose it to handlers.
   - Return generic 500 { code: "INTERNAL_ERROR", message, requestId } and log
     details with the request id; keep intentional 4xx apiError messages with
     requestId; map Zod errors to 400.
   - Disable x-powered-by, set express.json limit 100kb, and stop webhook
     signature, payment-start and refund failures from echoing provider text.
   - Add unit tests for the error handler.
4. Reviews: require a delivered, non-refunded order item for the product (403
   PURCHASE_REQUIRED), record order_item_id, allow one review per user/product
   (409 REVIEW_EXISTS) and add a migration with a unique (product_id, user_id)
   index. Check duplicates and apply to the hosted DB, reporting the result.
5. Seeds: seed and seed:team must refuse to run unless ALLOW_DEMO_SEED=true is
   set for that command; document the flag in .env.example and the runbooks.
6. Supply chain: add a CodeQL workflow (javascript-typescript,
   security-extended) for push/PR/weekly; protect production (required
   typecheck-build, no force-push, no deletion, enforced for admins).
7. Verify in a real browser (local production build): 8 pages x 1280/375 px,
   zero CSP violations, nonce on every server-rendered script, no horizontal
   overflow, theme toggle works, Stripe Payment Element renders under the policy
   on an unpaid order; API returns x-request-id, 500s are sanitized, a non-buyer
   review returns 403, seeds refuse without the flag; typecheck, lint, tests
   (50+) and build pass with sitemap still static ISR.
8. If you find evidence of unauthorized repository or deployment changes while
   working, stop feature work: preserve evidence, restore clean production,
   remove compromised deployments/branches/PRs, protect the branch, and report
   exactly what was exposed and which secrets must be rotated.
9. Update CHANGELOG, ROADMAP, ARCHITECTURE, PROJECT_BLUEPRINT, AGENTS, README,
   DATA_SOURCES and this prompt library; commit in focused commits, push
   via PR to production (required typecheck-build check), merge, fast-forward
   main (production:main), wait for CI + CodeQL + Vercel Ready, and run
   production smoke checks (headers/CSP, sitemap 1,679, cache, SEO, security).
```

**Outcome:** `apps/web/proxy.ts` (nonce CSP) + security headers and 7-host `next/image` allowlist in `next.config.ts`; theme + 4 JSON-LD blocks carry the nonce (`lib/server/nonce.ts`); `apps/api/src/http.ts` + sanitized `errorHandler` with 4 new tests (50/50); `20261230120000_review_integrity.sql` applied and review guard live (403/409); `seed`/`seed:team` refuse without `ALLOW_DEMO_SEED=true`; CodeQL workflow; `production` protected. An unauthorized rewrite of `production` and Dependabot PR #15 (26–28 Dec) was found and removed: clean `e7a44b2` restored, 14 compromised Vercel deployments deleted, PR #15 closed and branch deleted, live site verified clean; secret-rotation list recorded. Browser check: 0 CSP violations across 8 pages × 2 viewports, Stripe Payment Element renders; build keeps `○ /sitemap.xml 1h`; deployed and production-verified.

### 17. Manual PC Builder - additional RAM kits & storage drives

**Short ask (owner):** "In Ui need option for add aditional RAM,storage as they can add. in PC builder ui. Check it and update carefully"

**Expert-refined prompt:**

```text
You are a senior full-stack engineer. Extend RigBd's Manual PC Builder so a
shopper can add more than one RAM kit and more than one storage drive, without
breaking single-part builds, the Build Advisor, saved/shared builds or RigCheck.

Scope:
1. Data & API: allow `ram` and `storage` in /api/v1/builds/check, /builds/parts
   and /builds/manual to be either one UUID or an ordered UUID array (max 4,
   duplicates allowed). Add `build_items.position` (0 = primary, 1..3 = extras)
   via an idempotent migration and apply it. Extend BuildParts with extraRam /
   extraStorage plus listCategory / allSelectedParts / withCategoryList helpers
   so totals, item count, stock, manual save, duplicate, swap and add-to-cart
   include every entry. /builds/parts gains mode ("replace" | "add") and
   slotIndex so candidate compatibility is evaluated with the candidate
   appended (add) or swapped at that index (replace), capped at 4.
2. RigCheck: C2 must validate every RAM kit's type against motherboard.ram_type
   (single-kit messages unchanged; multi-kit messages say "All N memory kits
   (DDR5) match" or "X of N memory kits do not match ..."). C9 must count NVMe
   drives against motherboard.m2_slots and SATA drives against sata_ports, with
   clear per-count failure messages and the existing single-drive wording kept.
   C10 still requires at least one RAM kit and one drive.
3. UI (/pc-builder): under Memory (RAM) and Storage show extra cards
   ("additional kit N" / "additional drive N") with Change and Remove, and an
   "Add another memory kit" / "Add another storage drive" button with an n-of-4
   hint. The chooser opens in add mode for that action with the correct heading
   and sends mode/slotIndex. Keep drafts, remix, ?pin=, remove-promotes-next
   behaviour and mobile 375 px layout working; use the keyed ?parts= format
   only when a multi slot has 2+ entries and keep parsing legacy positional URLs.
4. Tests & docs: add RigCheck tests for multi-kit type mismatch, NVMe vs M.2
   slot counts, SATA vs port counts, add/replace candidate compatibility and
   the 4-entry cap; update README, ROADMAP, PROJECT_BLUEPRINT, ARCHITECTURE,
   AGENTS, DEMO_SCRIPT, CHANGELOG and docs/PROMPTS.md. Verify typecheck, lint,
   tests, build, and a real browser flow (public build -> add RAM -> add
   storage -> RigCheck passed -> save -> public build page) at 1280 px and
   375 px with zero CSP violations. Ship via a PR to protected production, then
   sync main.
```

**Outcome:** migration `20261230190000_build_item_positions.sql` applied; API accepts UUID or ordered UUID[] (max 4) for `ram`/`storage`, `/builds/parts` supports `mode` + `slotIndex`, `buildParts` hydrates `extraRam`/`extraStorage`, save/duplicate/swap/add-to-cart carry positions; RigCheck C2/C9 updated with per-kit and M.2/SATA-count messages; PC Builder UI shows additional-kit/drive cards, add buttons, add-mode chooser and keyed share URLs. 6 new tests (56/56); browser run ৳1,70,048 → +DDR5 kit ৳2,01,348 → +4TB SATA HDD ৳2,35,848 with RigCheck passed, saved build positions `ram@0/1`, `storage@0/1`, public page shows 10 parts, 375 px overflow 0, 0 CSP violations; deployed via PR #17.

### 18. Wave 2A - commerce completion (order history, returns/RMA, refunds, idempotency, webhooks)

**Short ask (owner):** "start" (after "only do the jwt secrets other's will be same and start then wave 2")

**Expert-refined prompt:**

```text
You are a senior full-stack engineer. Execute Wave 2A (commerce completion) on
RigBd without breaking the existing storefront, caching, CSP or auth.

1. Migration + DB (apply to hosted Supabase, RLS on, idempotent):
   order_events (order_id, type, message, visibility customer|internal, actor,
   metadata, created_at); orders.idempotency_key + unique (user_id,
   idempotency_key) where not null; return_requests (order_id, order_item_id,
   user_id, quantity, reason, status requested|approved|rejected|received|
   refunded|cancelled, staff_note, refund_amount, resolved_by/at, timestamps,
   one open request per item via partial unique index); refunds ledger
   (order_id, order_item_id, return_request_id, amount > 0, reason, provider
   stripe|cod_manual|mock, provider_refund_id, created_by); webhook_events
   (event_id pk, provider, type, processed_at).
2. API:
   - recordOrderEvent(db, event) best-effort writer; wire events into checkout
     (placed), confirmOrderPaid, fulfilment status changes (with tracking),
     COD auto-paid, cancel, returns and refunds, plus internal staff notes.
   - Rewrite order hydration: decorateOrders(orders, {events, includeInternal})
     loads sub-orders, items, events, returns, refunds in a fixed number of
     queries; GET /orders must not loop per order; /admin/fulfilment loads all
     items in one query. GET /orders/:id exposes events (customer-only unless
     team), returns, refunds, refund_total, refundable_remaining.
   - Checkout: accept Idempotency-Key header (or body key), replay existing
     order (replayed: true; resume PaymentIntent for unpaid/failed online),
     handle 23505 from the unique index the same way; store the key in the
     order-insert transaction with the placed event.
   - Payments: Stripe client timeout 10s + maxNetworkRetries 1; confirmOrderPaid
     accepts unpaid or failed and records payment_paid; add refundStripeAmount
     (partial/full, optional Stripe idempotency key); webhook dedupes by
     event.id (delete row on failure so Stripe retries), handles
     payment_intent.succeeded, payment_intent.payment_failed (unpaid→failed +
     event) and charge.refunded (internal event, mark refunded when fully).
     Allow /orders/:id/pay and sync-payment for failed online orders.
   - Returns/refunds: POST /orders/:id/returns (delivered item only; open
     request check + unique index; remaining-quantity limit; 403/409 codes);
     GET /admin/returns (optional status filter); PATCH /admin/returns/:id with
     actions approve|reject|receive|refund|cancel following RETURN_TRANSITIONS;
     refund default = item price × quantity capped at remaining balance, optional
     amount; POST /admin/orders/:id/refunds (item×qty or explicit amount);
     GET /admin/orders/:id (buyer + internal events); POST /admin/orders/:id/notes
     (internal). performRefund validates the ledger balance, calls Stripe before
     the DB write, records the refund row + event, flips payment_status only when
     refunds cover the total, and returns explicit REFUND_FAILED /
     REFUND_LEDGER_FAILED errors.
   - Pure helpers in orders-helpers.ts (roundBdt, refundableRemaining,
     refundExceeds, isFullyRefunded, defaultReturnRefund, canReturnAction,
     RETURN_TRANSITIONS) with unit tests.
3. Web:
   - apiClient merges custom headers; OrderView types for events/returns/
     refunds; checkout page sends one Idempotency-Key per attempt.
   - Order page: treat failed payments as retryable (not polled), add
     "Returns & refunds" (existing requests with status badges, notes, refund
     amounts; per-delivered-item Request return form with qty + reason),
     "Order history" timeline from customer events, and a Refunded (partial/
     full) row in the summary.
   - New /admin/returns page (Open / Refunded / Rejected-cancelled / All tabs,
     cards with order/buyer/item/reason/total/payment, note + amount inputs,
     Approve / Reject / Mark received / Refund actions using Sonner toasts);
     add "Returns & refunds" to the admin nav for staff/manager/admin.
4. Verify: typecheck, lint, unit tests, build; API flow covering idempotent COD
   + online checkout replay, fulfilment events, COD paid, return request →
   approve → receive → refund, partial → full refund, over-refund rejection,
   internal note visibility, failed-payment retry, and cleanup restoring stock;
   browser flow (customer request → staff queue refund → refunded order view at
   375 px) with zero console/CSP issues. Update CHANGELOG, ROADMAP, README,
   ARCHITECTURE, PROJECT_BLUEPRINT, AGENTS and this prompt log; ship through a
   PR to protected production, fast-forward main, verify the Vercel deployment
   and production smoke.
```

**Outcome:** migration `20261230200000_order_events_refunds_returns.sql` applied; `order_events`, `return_requests`, `refunds`, `webhook_events`, `orders.idempotency_key` live; checkout idempotency replay; failed→paid transitions and `/pay` retry; `decorateOrders()` fixed-query hydration; returns/RMA customer + `/admin/returns` staff UI; refund ledger + staff partial/full refunds + notes; webhook failed/refunded + dedupe + timeouts. 7 new unit tests (63 total); API flow 31/31; browser flow passed at 1280 + 375 px with 0 console/CSP issues; deployed via PR #19.

## Rules for this log

- Keep only core project prompts and the refined wording.
- Record failures and corrections honestly; never include secrets or personal data.
- The prompt log records what was executed; the enhanced prompt library preserves the owner's short asks alongside the expert-refined version for GED 1005 evidence.
