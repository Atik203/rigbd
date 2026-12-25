# RigBd — Roadmap & Upgrade Plan

> **Updated:** 25 Dec 2026 · **Scope:** single-vendor tech shop (StarTech.com.bd model) — one company, RigBd, sells and ships all inventory.
> This roadmap tracks everything beyond the current release: fixes first, then the flagship Build Advisor + Manual PC Builder, roles/team operations, page-by-page polish and platform hardening.

**Status legend:** ✅ Done & verified · 🟡 Partial / usable with gaps · ⛔ Not built · 🧭 Planned · 🔁 Superseded / retired
**Priority:** P0 now · P1 next · P2 later / nice to have · **Effort:** S ≤ 1 day · M 2–4 days · L 1–2 weeks

Companion docs: [Blueprint with status icons](docs/PROJECT_BLUEPRINT.md) · [Architecture](docs/PROJECT_BLUEPRINT.md#7-architecture--tech-stack) · [AI evaluation](docs/ai-evaluation.md) · [Prompts log](docs/PROMPTS.md)

---

## 1. Where we are now

RigBd is live at **https://rigbd-web.vercel.app/** with the storefront redesign v2, Spec Bench 3D (GPU/monitor), admin merchandising console, **AI Build Advisor v2** and the **Manual PC Builder** (`/pc-builder`). On 23 Dec 2026 the store was corrected to **single-vendor** (no external sellers), roles were changed to `customer / staff / manager / admin`, Stripe confirmation was made immediate, and the flagship builder shipped.

| Area | Status | Done now | Main gap |
|---|---|---|---|
| Catalog v2 (home, catalog, PDP, header, footer) | ✅ ~96% | v2 design system, mega menu, search suggestions, interactive PDP, Spec Bench 3D, **catalog v3 category-aware facets** (spec filters, department-scoped multi-brand search, disjunctive counts, price/rating/availability, mobile drawer, chips), **PC Builder** in header/mega menu/PDP, Sonner toasts | Search is `ILIKE`; 403 hotlink images |
| SEO & metadata | ✅ ~95% | `robots.txt` + `sitemap.xml` (1,679 URLs: 4 static + 20 departments + 1,655 products; **prerendered hourly ISR** from the lightweight `/products/sitemap` index), `metadataBase` + per-page `generateMetadata` (catalog category titles, products), canonicals, OG/Twitter cards (`og-cover.jpg` 1200×630 + `logo.png`), JSON-LD (Organization, WebSite+SearchAction, Product, BreadcrumbList), `noindex` on auth/transactional/private pages | Submit sitemap in Google Search Console; trust/policy pages still to write |
| Cart | ✅ ~96% | Server cart, qty/stock caps, live badge, Inside/Outside Dhaka zone toggle (৳80 / ৳130), Cash on Delivery info, single-vendor copy, **Add all to cart** from AI + manual builds (re-validated stock) | Remove has no undo; out-of-stock line edge cases |
| Checkout & payment | ✅ ~92% | Stripe PaymentIntent + signed webhook, mock provider, atomic stock, instant reconcile, **checkout v2** (accessible form, saved/new address, zone fee, COD or card), **Pay now retry** for unpaid orders, real Stripe refund + PaymentIntent cancel on customer cancel | 3DS explicit state, checkout idempotency, returns/RMA, partial refunds on staff cancel |
| Orders & fulfilment | ✅ ~88% | **v2 orders list & detail** (step timeline, tracking, COD collect-on-delivery, success/placed states, cancel confirm, buy again), **PDF invoice download**, staff fulfilment queue with valid transitions + cancel/restock + COD auto-paid on delivery | Dated status events, pagination/filters, packing slip print, partial refunds |
| Roles & team | 🟡 ~65% | `customer/staff/manager/admin`, DB-checked auth on every request, `/admin/users` create/role/reset/deactivate, seeded staff/manager | No audit log, no granular permission map, no self-service password reset |
| Google OAuth | ✅ 100% | **Continue with Google** on login + register (Authorization Code flow, signed state + nonce cookie, verified-email linking, new users as `customer`, friendly error redirects, 4 unit tests, env + Vercel config); redirect URIs registered; **real sign-in completed in production** (owner's Google account linked via `google_id`); callback error paths verified; login/register UI tested at 1280 & 375 px | — (optional future providers such as Facebook/Apple are not planned) |
| Admin console | 🟡 ~70% | Dashboard, banners CRUD, offers, product moderation, orders & fulfilment, team & roles | No categories/spec templates, reviews moderation, support inbox, AI runs, analytics |
| Build Advisor (AI) | ✅ ~92% | **v2**: prompt v2, strict `json_schema` outputs + fallback, per-user rate limits (10/10 min, 60/day), token/latency logging, admin-safe attribution, image-rich swap suggestions with budget impact, honest warnings/RigCheck badges, **Open in manual builder** | Learned ranker / v3 prompt (post-course); optional streaming |
| Manual PC Builder (StarTech-style) | ✅ ~90% | **Live at `/pc-builder`**: public draft, 8 slots, server-annotated chooser with spec facets/search/sort/pagination, compatible-only default + blocked reasons, live C1–C12 RigCheck panel, wattage/PSU target, budget gauge, save/share/copy link/remix, My builds, add-all-to-cart, PDP pin + advisor handoff, 375/1280 verified | Optional peripherals slots (`Monitor`, keyboard…) not included yet; drag-and-drop reorder N/A |
| AI evaluation & guardrails | ✅ ~85% | 30 scenarios, real `gpt-6-luna` run: budget 100% (28/28), use 100% (29/29), brand P/R/F1 100%, clarify 100%, BN 100%, schema 100%, latency p50 1,548 ms / p95 3,110 ms, tokens 2,055 avg; mock eval gate in CI; rate limits + timeout | Cost-per-scenario table and v1→v2 comparison kept light; no human-labelled brand dataset |
| Messaging / realtime | ⛔ ~5% | Tables exist (`conversations`, `messages`, `message_reads`) | No API, no UI, no realtime transport (API runs on Vercel serverless) |
| Testing & CI | 🟡 ~55% | Typecheck, lint, build, **46 unit tests** on Vitest 5.1.2 (27 RigCheck/builder + 14 catalog facets + 4 OAuth + mock eval gate); API endpoint suite + Playwright E2E (builder 46, catalog 37, auth/toasts, SEO) run locally; CI runs lint + tests + build; **0 open Dependabot alerts** | No API integration tests in CI, no committed Playwright suite, no E2E job |
| Docs & deliverables | 🟡 ~50% | README (banner, badges, screenshots, API/roles/architecture), blueprint, PROMPTS, real eval v2, this roadmap | ARCHITECTURE.md, DEMO_SCRIPT.md, DATA_SOURCES.md, slides, video, portfolio pack |
| Images & licensing | 🟡 ~20% | Branded fallback on 403/404 | 1,610 products hotlink external images, 0 in Supabase Storage, 45 missing |

**Overall:** roughly **83%** of the original blueprint + redesign extras is done and live; the biggest missing verticals are now **ops/admin depth**, **checkout/order polish (returns, events)**, **messaging**, **committed QA coverage** and **submission deliverables**.

### Verified on 23 Dec 2026

- `pnpm typecheck`, `pnpm --filter @rigbd/web lint`, `pnpm test` (46/46), `pnpm build` pass; public repo community health 100% with secret scanning + push protection, Dependabot security updates and private vulnerability reporting enabled.
- Production smoke: home, catalog (+ filters), GPU/monitor/laptop PDPs, 404s, Build Advisor, login/register, cart→checkout, admin console, seller/staff fulfilment, auth redirects and API probes all return expected status.
- Verified 23 Dec: real Stripe PaymentIntent created/cancelled locally, **Pay now** reuses the open intent, cancelled orders never show "Confirming payment" and cannot be paid, COD checkout (৳80 inside / ৳130 outside) runs placed → confirmed → packed → shipped (tracking required) → out for delivery → delivered with auto-paid, and invoice PDFs download for both COD and online orders.
- Verified 23 Dec (later): **Manual PC Builder + Build Advisor v2** — API suite 39/39 (chooser filters, compatible-only, server annotations, check totals/wattage, save, share, duplicate, add-to-cart, extract rate limit, server-side model attribution, swap-options), Playwright E2E 46/46 (guest builds a full PC, incompatible boards blocked, draft survives reload + login, save/public/copy link/add to cart, My builds rename/duplicate/remix, public page + visitor remix, private build hidden from guests, advisor extraction → build → swap → manual handoff, PDP “Build around this part”, mobile 375 px), overflow audit empty/selected at 375–1440 px; real `gpt-6-luna` eval v2 100% across all metrics (30/30 strict JSON schema).
- Resolved since audit: `robots.txt` and `sitemap.xml` now live (1,679 URLs), metadata/OG/JSON-LD added; Stripe confirm→"Paid" lag addressed (immediate reconcile + short polling); production model env corrected to `gpt-6-luna`.
- Public-repo hardening (repo made public 23 Dec): live demo credentials rotated (admin/manager/staff/customer) with new random passwords stored only in `.env.local`; legacy `seller1..4` staff accounts deactivated; `JWT_SECRET`/`JWT_REFRESH_SECRET` rotated; seed scripts now require `DEMO_*_PASSWORD` env values (no hardcoded passwords; `.env.example` placeholders). Google OAuth confirmed end-to-end in production (real Google account linked).
- SEO verification: `/robots.txt` 200, `/sitemap.xml` 1,679 unique URLs (1,655 products + 20 departments + 4 static), home + product JSON-LD valid (Organization, WebSite, Product with BDT offer, BreadcrumbList), category metadata/canonical, OG/Twitter tags, noindex on login/register/cart/checkout/orders/account/admin, public shared builds indexable and private ones not.
- Public-repo security verification (23 Dec, production): published passwords return 401 for all four demo roles and both legacy seller accounts; rotated admin/manager/staff/customer credentials sign in; deployed API signs session JWTs with the rotated `JWT_SECRET`; admin lists team users (200), staff forbidden (403); Google OAuth start still 302 with a state signed by the new secret — 15/15 checks.
- Docs & docs tooling (25 Dec): all markdown docs (`README`, `ROADMAP`, `docs/PROJECT_BLUEPRINT`, `AGENTS`, `CONTRIBUTING`, `SECURITY`, `CHANGELOG`, `docs/PROMPTS`) audited against the live build; stale test counts (28 → 46) and pending OAuth/Search-Console notes corrected; `docs/PROMPTS.md` gained an expert-refine workflow and a reusable **enhanced prompt library** of the owner's short asks rewritten for expert execution.
- Deployment hygiene (25 Dec): Vercel preview deployments disabled on both `rigbd-web` and `rigbd-api` (`previewDeploymentsDisabled: true`) after finding **15 `main` preview builds + 14 Dependabot preview builds** on `rigbd-api` in 14 days; only `production` pushes deploy now, and `production:main` syncs CI without creating a Vercel build.
- Invocation reduction (25 Dec): `/sitemap.xml` was being rendered dynamically — **18 API calls on every request** (17 catalog pages + categories). It is now **static hourly ISR** reading one new `GET /api/v1/products/sitemap` index (1,655 rows, 1 call) + cached categories. Added `apiServerCached()` (Next Data Cache, 60–300 s) for home (8 calls), catalog, product pages and header chrome, plus `Cache-Control: public, s-maxage…, stale-while-revalidate…` on public API GETs (categories/brands 300 s, products/facets/product/home/banners 60–120 s, search suggest 30 s, sitemap index 600 s) — authenticated and 404 responses stay uncached. Verified locally: build shows `○ /sitemap.xml` (1h revalidate, 1,679 URLs); after warming home/catalog/PDP, stopping the API entirely still returned 200 for all of them from Data Cache; sitemap endpoint returns 1,655 unique slugs.
- Real-model AI evaluation v2 (`gpt-6-luna`, prompt v2, 30 scenarios): written to [docs/ai-evaluation.md](docs/ai-evaluation.md).
- Single-vendor role migration applied to hosted DB: `seller` → `staff`; manager/staff demo accounts seeded; DB-checked auth rejects deactivated accounts immediately. Builder v2 migration `20261223160000_builder_v2.sql` applied (`builds.source`, `builds.pinned_product_id`, `ai_runs.user_id`).

---

## 2. Flagship: Manual PC Builder + Build Advisor v2

> **Status 23 Dec 2026 — shipped & verified (v2).** `/pc-builder` (8 slots, server-annotated chooser with facets, live C1–C12 RigCheck, wattage/PSU, budget, save/share/remix, My Builds, add-all-to-cart, PDP pin), Build Advisor v2 (prompt v2, strict `json_schema` outputs, rate limits, telemetry, image-rich swaps, manual handoff) and eval v2 are live. API suite 39/39, Playwright E2E 46/46, real-model eval 30/30. Remaining nice-to-haves: optional peripherals slots (monitor/keyboard) and learned ranking (post-course).

### 2.1 Reference: how StarTech's PC Builder works (observed 23 Dec 2026)

Source: `https://www.startech.com.bd/tool/pc_builder` (own copy and UX observations only — no assets or text reused).

- **Component slots:** Core Components — CPU*, CPU Cooler, Motherboard*, RAM*, Storage*, Graphics Card, Power Supply, Casing*; Peripherals & Others — Monitor, Casing Cooler, Keyboard, Mouse, Speaker, Headphone, Wi-Fi adapter/LAN, etc. (* = required).
- **Choosing a part:** every slot has a **Choose** button that opens a dedicated chooser (`/choose?component_id=…`) with **category-specific facets** (for CPU: price slider, generation, series, socket, cores, threads, clock speed, cache), free-text search, sort and an **Add** button per product.
- **Sticky build bar:** "Hide Unconfigured Components", **Estimated Wattage**, total price, item count, **Add to Cart**, Save, Print, Screenshot.
- **Takeaway:** users expect a step-by-step, filterable picker per component with a running total and add-all-to-cart — and they expect compatibility guards so they cannot buy mismatched parts.

### 2.2 What RigBd has vs what to build

| Capability | Today | Target |
|---|---|---|
| Describe in Bangla/English → AI intent → build | ✅ works (`gpt-6-luna` after 23 Dec fix) | Keep; improve prompt + evaluation + no raw model names in UI |
| Guided budget form | ✅ works | Same shared "Build Sheet" |
| Manual pick part-by-part | ⛔ missing | **`/pc-builder`** with slots, chooser, live RigCheck |
| Live compatibility while choosing | 🟡 only after build/swap | Per-rule checklist + candidate annotations |
| Estimated wattage / PSU headroom | 🟡 builder-only | Live meter in builder bar |
| Saved builds UI | 🟡 API exists (`GET /me/builds`) | `/account/builds` with rename/share/delete/add-to-cart |
| Swap suggestions | 🟡 text list, no images | Image, price delta, "why compatible", budget impact |
| Share build | 🟡 public page exists, no copy-link/remix | Copy link, visibility toggle, remix into builder |
| Rate limits / cost controls on AI | ⛔ missing | Per-user limits, token logging, fail-closed fallback |

### 2.3 Manual PC Builder — target UX

**Route:** `/pc-builder` (public to use, sign-in only to save / add to cart). Optional entry points: "Build your own" in header Build Advisor menu, PDP button **"Build around this part"** (pins that product into its slot), empty state of Build Advisor, share pages ("Remix this build").

1. **Slot rail** — ordered required/optional slots: Processor*, Motherboard*, RAM*, Storage*, Graphics Card (required for gaming/editing/streaming/3D; optional for office), Power Supply*, Case*, CPU Cooler (optional if CPU includes one). Each slot shows selected part card (image, name, key specs, price, stock), "Choose / Change" and a remove button. Empty slots show "Choose processor" plus one-line guidance.
2. **Part chooser** — inline drawer or route `/pc-builder/choose/[category]`:
   - Search + sort (price asc/desc, rating, newest) + pagination.
   - Category-driven filters generated from `categories.spec_schema` (CPU: socket, cores, TDP, iGPU; motherboard: socket, form factor, RAM type, M.2 slots; RAM: type, capacity, speed; GPU: VRAM, length, TDP, recommended PSU; case: form factor support, max GPU length, cooler height; PSU: wattage, efficiency; storage: kind, capacity; cooler: socket, kind, height).
   - **"Compatible with current build" toggle ON by default**; incompatible candidates are hidden or disabled with a one-line reason ("Needs AM5 socket — your CPU is LGA1700").
   - Product rows: image, name, brand, 2–3 key spec chips, price/regular price, stock, **Add** button; "Why it fits" details expander.
   - Server annotates candidates with compatibility from the RigCheck engine (never client-side guesses).
3. **Sticky build bar** (bottom on mobile, right rail on desktop): running total, item count, optional budget gauge, **estimated load watts** (`ceil((CPU TDP + GPU TDP) × 1.4)` and GPU recommended PSU), RigCheck status ("3 checks passed · 2 need attention · 2 parts to choose"), **Save build**, **Share** (when signed in), **Add all to cart** (disabled until required parts present, all in stock, RigCheck passes; inline explanation of the blocker).
4. **Live RigCheck panel** — rule-by-rule list (C1–C12) with pass / fail / pending: socket, RAM type, form factor, GPU clearance, cooler socket + height/radiator, PSU wattage + GPU recommendation, PSU form factor, storage interface, required parts, stock, budget. Each failure gives the fix ("Change PSU to at least 650W or pick a lower-TDP GPU").
5. **Persistence & handoff** — draft kept in `localStorage` + serialisable URL param hash (`?parts=cpuId,moboId,…`); sign-in prompt preserves the build (`/login?next=/pc-builder&build=…` or save draft in sessionStorage). Save creates a build (source = `manual`); share makes it public at `/build/[slug]`; "Remix" opens the manual builder with those parts; "Ask AI to improve this" can prefill Build Advisor intent.

### 2.4 Manual PC Builder — backend changes

| Change | Detail | Effort |
|---|---|---|
| Structured RigCheck | Add `checkBuildDetailed(parts, opts)` in `apps/api/src/builds/rigcheck.ts` returning `{ id, rule, title, status: "pass"\|"fail"\|"pending"\|"info", message, categories }[]` + `{ ok, missing, total, estimatedWattage, recommendedPsuW }`. `validateBuild` stays as a thin wrapper so existing builder/swap behaviour is unchanged. | S–M |
| `POST /api/v1/builds/check` | Auth optional. Body `{ items: { processor?: id, motherboard?: id, … }, requireGpu?: boolean, budgetBdt?: number }`. Returns checks, missing required categories, totals, wattage, per-item stock/price. Used by slot rail + bar. | M |
| `POST /api/v1/builds/parts` | Auth optional. Body `{ category, selected: {…id map}, q?, brand?, sort?, page?, pageSize?, compatibleOnly?, inStock? }`. Returns `{ items: product & { compatible, reasons[] }, total, page, pageSize, facets }`. Reuses catalog queries + spec-filter allowlist. | M |
| `POST /api/v1/builds/manual` | Auth required. Body `{ items, title?, isPublic?, intentSummary? }`. Re-validates with `checkBuildDetailed` (must pass), saves `builds` + `build_items` with `source='manual'`, does **not** write a fake `ai_runs` row. Returns build. | S–M |
| Extend `builds` | Add `source` (`ai` \| `guided` \| `manual`), optional `pinned_product_id`; UI shows badge. Migration additive. | S |
| `POST /builds/:id/add-to-cart` | Re-validate visibility/stock, reject if any item inactive/unapproved/out of stock, return `{ cart, skipped? }`; emit cart-change on client (done for Build Advisor). | S |
| Builds list & duplicate | `GET /me/builds?cursor`, `PATCH /builds/:id` already supports title/isPublic; add `POST /builds/:id/duplicate` (to remix/modify) + My Builds page. | S–M |
| Catalog filters | Support spec-range filters (e.g., `spec.wattage >= 650`, `spec.socket = AM5`) via a safe allowlist per category; cache facet counts. | M–L |

### 2.5 Build Advisor v2 (AI) — improvements

**Done 23 Dec:** provider compatible with `gpt-6-luna` (`max_completion_tokens`, no fixed temperature for gpt-5+/gpt-6 models), production env set to `gpt-6-luna`, raw vendor model name no longer shown in the advisor UI, eval script loads env and executed against the real model (30/30 scenarios).

**Next:**

| Item | Detail | Pri / Effort |
|---|---|---|
| Prompt v2 | Add explicit rules for multi-use phrasing ("gaming + editing" → primary + notes), monitor/peripherals exclusion, budget sanity ranges (5,000–2,000,000 BDT), avoid-brands, form-factor synonyms, Bangla/Banglish currency variants, injection-resistance examples. Store under `apps/api/src/ai/prompts/v2.ts` and bump `PROMPT_VERSION`. | P1 · M |
| Strict structured outputs | Prefer `json_schema` strict response format (fallback to `json_object` + Zod when unsupported); keep enum constraints & missing-field logic. | P1 · S–M |
| Eval v2 report | Record latency p50/p95, token usage/cost per scenario, schema-validity rate, preference precision/F1, error taxonomy, per-prompt-version and per-model comparison table in `docs/ai-evaluation.md`; add v1→v2→v3 log in `docs/PROMPTS.md`; run mock eval in CI (gate ≥ 90% budget, 100% schema). | P1 · M |
| Guardrails & cost | Per-user rate limit (e.g., 10 extracts / 10 min), daily cap, OpenAI timeout 25s, log `ai_runs.user_id`, `token_usage`, `validation_errors`; never trust client-supplied `model`/`promptVersion` (server records them). | P1 · S–M |
| UX polish | Humanise `missingFields` labels, warning-aware RigCheck badge (don't say "passed" when over-budget warning exists), image-rich swap list with reasons, "My builds" link, `<title>` metadata wrapper; show confidence as a simple bar; remove dead ends for guest users (login keeps `next`). | P1 · M |
| Handoff | "Convert to manual builder" on any AI build; "Build around this part" from PDP pins the product into `/pc-builder`; `?pin=<slug>` support for AI builder. | P1 · S–M |
| Deterministic builder | Use stated resolution target and rating in scoring (currently only partially used), expose per-part reasons in manual phase, simulate across budgets in CI. | P2 · M |

### 2.6 Acceptance criteria (flagship)

- A signed-out visitor can build a complete compatible PC manually at `/pc-builder`, see live RigCheck results and estimated wattage, and is prompted to sign in without losing the build.
- Incompatible parts cannot be added unless the user explicitly picks a "show incompatible" filter — and then **Add** stays disabled with a reason.
- "Add all to cart" works for both AI and manual builds, syncs the header cart badge, and fails clearly on stock/price changes.
- Saved builds appear in `/account/builds`; share links work for private owner and public visitors; "Remix" reopens the builder with parts.
- Build Advisor returns structured intent with `gpt-6-luna` without exposing model internals; eval report shows real-model metrics and prompt versions.
- RigCheck unit tests cover every rule (C1–C12), partial builds, and every base category combination.

---

## 3. Roles, team & operations (single-vendor)

### 3.1 Completed 23 Dec 2026 (verified)

- ✅ Role migration `20261223120000_single_vendor_roles.sql`: `customer / staff / manager / admin`; legacy `seller` users mapped to `staff`; hosted DB updated.
- ✅ `requireAuth` now reloads the user from DB each request → role changes/deactivation take effect immediately (verified: deactivated account got 401 on next call; logged-in token rejected).
- ✅ `/admin/users` API (list/create/PATCH role+active/reset password, admin-only), guard against self-demotion and removing last active admin.
- ✅ `/admin/users` page: create staff/manager/admin, change role, deactivate, reset password; Team / Customers tabs.
- ✅ Admin console access for staff (fulfilment queue), manager (dashboard, products, offers, banners, orders), admin (all + team & roles); nav filtered by role; staff redirected to `/admin/orders`.
- ✅ Fulfilment API/UI `/admin/fulfilment`: all sub-orders as one RigBd queue, valid transitions, tracking required to ship, cancel restocks.
- ✅ Demo accounts seeded from `DEMO_*` env values; passwords live only in gitignored `.env.local` (`.env.example` holds placeholders). Production demo credentials were rotated after the repo went public; legacy `seller1..4` staff accounts are inactive.
- ✅ Removed seller/multi-vendor surfaces: top-strip/footer/account "Sell on RigBd", seller apply/orders pages redirect, `/admin/sellers` → `/admin/users`, "Sold by RigBd" copy, flat ৳60 delivery, register copy.

### 3.2 Target role model

| Capability / area | Customer | Staff | Manager | Admin |
|---|---|---|---|---|
| Shop, cart, own orders/builds, reviews | ✅ | ✅ | ✅ | ✅ |
| Console access | — | `/admin/orders` | all except Team & roles | all |
| Orders: view, confirm, pack, ship, deliver, cancel/restock | — | ✅ | ✅ | ✅ |
| Refunds / returns approval | — | request | ✅ (planned) | ✅ |
| Products, offers, banners | — | — | ✅ | ✅ |
| Catalog categories & spec templates | — | — | ✅ (planned) | ✅ |
| Customers lookup (PII-scoped) | — | limited (ship-to only) | ✅ (planned) | ✅ |
| Team & roles: create/edit/deactivate/reset password | — | — | — | ✅ |
| Audit log & settings | — | own actions | read | ✅ |

**Next role/ops work:**
- P0: `audit_logs` table + helper writing actor/action/entity/before/after for every team/admin mutation; add an `ALLOW_DEMO_SEED` guard so `seed`/`seed:team` can never overwrite production accounts (the published seeded admin password is already rotated, seeds read `DEMO_*_PASSWORD` from `.env.local`, and legacy `seller1..4` accounts are inactive).
- P0: shared `permissions.ts` in `@rigbd/shared` + `requirePermission()` middleware; `/auth/session` returns permissions; page-level guards (not just layout) for each console section.
- P1: staff self-service password change + admin forgot/reset password flow; login rate limiting; optional short-lived tokens/refresh rotation.
- P1: retire legacy `sellers` table + `products.seller_id`/`sub_orders.seller_id` grouping in a staged migration (keep internal "RigBd" house record until then); one fulfilment record per order.
- P1: admin order detail page (inside console) with buyer/address/items/payment/timeline/internal notes/print invoice/packing slip; filters, search, pagination.
- P1: products workspace: edit name/brand/description/price/stock/specs from `categories.spec_schema`, publish/unpublish, bulk stock/price; image uploads to Supabase Storage.
- P2: categories & spec-template CRUD; review moderation; support inbox; AI runs dashboard; analytics; settings; optional `super_admin` tier.

---

## 4. Page-by-page polish map (from the four role audits)

### 4.1 Customer commerce (cart → checkout → payment → orders → invoices)

| Page | Current | Upgrade | Pri / Effort |
|---|---|---|---|
| Cart (`/cart`) | v2 design, qty/remove, Inside/Outside Dhaka zone toggle (৳80/৳130), COD info ✅ | Remove undo, low-stock/out-of-stock states, skeleton, retry | P1 · S |
| Checkout (`/checkout`) | ✅ **Rebuilt v2**: accessible `<form>`, saved/new address with labelled fields + district select, delivery-area radios (৳80/৳130), Cash on Delivery vs Pay online, sticky summary, `?zone=` handoff, error/loading/empty/login states | Add explicit 3-step progress on the payment step, inline field-level errors, address book quick-add, checkout idempotency | P1 · S–M |
| Stripe form | ✅ Token-aligned flat appearance, non-blocking reconcile, network error handling, inline Pay-now retry panel on order detail | 3DS return handling polish, preload Stripe.js on checkout mount, dark-mode payment element variables | P2 · S |
| Order confirmation | ✅ COD success banner on order detail ("pay on delivery"); online payments show received banner after `?placed=1` | Add confirmation email/receipt, ETA copy, continue-shopping block | P2 · S |
| Orders list (`/orders`) | ✅ **Rebuilt v2**: filter tabs (All/Active/Delivered/Cancelled), item thumbnails, payment + fulfilment badges, COD labels, Invoice button, View order, skeletons, empty/error states | Pagination or "load more" beyond 50, search by order number, API N+1 fix (`loadOrder` per row) | P1 · S–M |
| Order detail (`/orders/[id]`) | ✅ **Rebuilt v2**: step timeline with current step, courier/tracking card, COD + zone + payment summary, delivery address, COD/success banners, **Pay now** panel (Stripe PaymentElement or mock), **Invoice PDF**, Buy again, cancel confirmation, polling only for active unpaid online orders (stops after ~15s) | Dated per-step history (`order_events`), courier deep link/copy, ETA, support link, request return | P1 · M |
| Invoice PDF | ✅ **Shipped**: `GET /api/v1/orders/:id/invoice` (owner/team) → `pdf-lib` A4 PDF with BDT amounts (standard font; no ৳ glyph), buyer/ship-to, items, subtotal/delivery/total, payment/COD/status stamp, fulfilment/tracking, page numbers; buttons on order detail + orders list; verified `%PDF-` + auth | Embedded Unicode/Noto font for ৳ + Bangla text, automated PDF text-content test, packing slip variant | P2 · S–M |
| Cancel / refund / returns | ✅ Customer cancel: confirmation panel, restocks, cancels open Stripe PaymentIntent, **real Stripe refund** when paid, never marks cancelled orders paid; COD cancel = no payment taken. Returns/RMA flow still ⛔ | Staff partial-cancel refund logic + refund ledger, return/RMA request flow after delivery | P1 · M |

### 4.2 Customer account, auth & content

| Page | Upgrade | Pri / Effort |
|---|---|---|
| Login / Register | `next` preserved through links; role-aware landing (staff/manager/admin → console); `autoComplete`, live errors (`role="alert"`), show/hide password, safe `next` validation, already-signed-in redirect, v2 layout | P0 · M |
| Forgot / Reset password | New pages + APIs (email delivery via Resend/Postmark or admin-assisted reset initially) | P1 · M |
| Account center `/account` | Server-guarded layout + Overview, Profile (name/phone/avatar), Security (change password), Addresses CRUD (auto-default first, promote on delete), My Builds, Wishlist, saved offers | P1 · M–L |
| Build Advisor / `/build/[slug]` | Metadata + OG, warning-aware badge, ordered parts, copy-link/remix, My Builds nav, humanised labels, remove raw `budgetBdt` text | P1 · M |
| Search | `/catalog?q=` heading shows “Results for …”, preserves `q` on clear/empty, dynamic metadata (`noindex` for query pages) or dedicated `/search` | P1 · S–M |
| Trust & policy pages | `/about`, `/contact` (form + API), `/shipping-returns`, `/warranty`, `/privacy`, `/terms`; link from footer, PDP trust bullets and checkout | P1 · M |
| Error/loading/empty states | `app/error.tsx`, `global-error.tsx`, route `loading.tsx` skeletons (catalog/PDP/orders/admin/account), 404 with search + Build Advisor; `getSession` distinguishes outage from logged-out | P0 · M |
| Header/account/mobile/footer | Role-aware console links ✅; add Account/Addresses/My Builds/Help links, preserve `next` on sign-in CTAs, dark-mode search input contrast bug, accessible menu attributes, toast system for actions | P0/P1 · M |
| SEO | ✅ | `lib/seo.ts` (SITE_URL, OG/Twitter helpers, JSON-LD builders), `app/robots.ts`, `app/sitemap.ts` (1,679 URLs, **prerendered hourly ISR** via lightweight `/products/sitemap`, API-down fallback), root `metadataBase` + default OG/Twitter/robots, per-page `generateMetadata` (home, catalog categories, products, builders, shared builds), noindex layouts for auth/cart/checkout/orders, Organization + WebSite + Product + BreadcrumbList JSON-LD, deterministic product sort tie-breakers, `apiServerCached` Data Cache + public CDN `Cache-Control` headers, optional Search Console verification env |
| PDP extras | Link “Sold and shipped by RigBd” info to shipping/warranty pages, verified-purchase review gating, wishlist/share, visible stock state | P1 · S–M |

### 4.3 Internal fulfilment & admin console

| Page | Upgrade | Pri / Effort |
|---|---|---|
| Admin dashboard | Role-aware KPIs/alerts; remove legacy seller copy ✅; charts (7/30-day revenue/orders), queue shortcuts, skeletons | P1 · M |
| Orders & fulfilment (`/admin/orders`) | v1 queue live ✅; add filters/date range/pagination, dedicated detail view, internal notes, invoice/packing slip print, bulk actions, order events | P1 · M–L |
| Products (`/admin/products`) | Pending/approved/rejected tabs + offer control live; add edit form driven by `spec_schema`, image management (Storage upload), bulk price/stock, archive/restore, audit | P1 · L |
| Offers / Banners | CRUD + preview live; pagination/filters, image upload instead of URL-only, audit log, theme preview using tokens | P1 · S–M |
| Team & roles (`/admin/users`) | v1 live ✅; add search/pagination, audit trail, last-login, invite/email, optional permissions map UI | P1 · S–M |
| Catalog categories | ⛔ missing: list/edit categories, `spec_schema` editor, ordering | P1 · M |
| Reviews moderation | ⛔ missing: list/filter/hide, reply, purchase-verified flag | P1 · S–M |
| Support inbox | ⛔ missing: conversations list/thread/reply (needs messaging backend) | P1 · L |
| AI runs | ⛔ missing: table of extractions (model, prompt version, schema ok, latency, tokens), filter/summary | P2 · S–M |
| Audit log / Settings | ⛔ missing: actor/action/entity timeline; store settings (delivery fee, thresholds, support info) | P2 · M |

### 4.4 Internal ops UX direction

- Use the existing chrome sidebar pattern (`AdminShell`) with role-filtered nav, section labels and role chip; keep `prefetch={false}` on gated links.
- Cards over tables on mobile; filter pill bars + search consistent across lists; skeleton loaders; inline edit panels with `aria-live` feedback.
- Reuse primitives from `components/admin/ui.tsx`; add shared `Table`, `FilterBar`, `Dialog` (focus-trap) primitives before building more pages.
- All destructive actions require confirmation dialogs (cancel order, cancel shipment, delete banner, reject product, deactivate team member).

---

## 5. Backend, data & security backlog

### P0 — before public launch
- **Secrets & seed safety — ✅ mostly done (23 Dec):** production demo credentials and JWT secrets were rotated after the repo went public; seeds read `DEMO_*_PASSWORD` from `.env.local` and refuse to run with missing/short values; legacy `seller1..4` accounts are seeded inactive; live passwords removed from README/ROADMAP/`.env.example`. **Remaining:** `ALLOW_DEMO_SEED` guard so `seed`/`seed:team` can never reset production passwords/roles silently.
- **Payments fail-closed — ✅ done:** `PAYMENT_PROVIDER` must be explicit in production (`payments.ts` throws otherwise); `mock` only when explicitly selected for local/CI.
- **Webhook hardening — 🟡 partly done:** raw-body signature verification, try/catch, and `amount` / `currency` / `metadata.order_id` vs `payment_ref` checks are live. **Remaining:** handlers for `payment_intent.payment_failed` and `charge.refunded`, and an event-id dedupe table.
- **Abuse controls — 🟡 partly done:** AI extract is rate-limited (10/10 min, 60/day per user) and provider calls have timeouts. **Remaining:** rate limits on login/register/password reset and explicit Stripe request timeouts.
- **Reviews integrity:** require a delivered order item, one review per user/product, add moderation status.
- **Input safety:** UUID validation for `:id` params (avoid 500s), sanitize error handler (no raw PG/Stripe messages), validate admin/seller-facing lookup shapes.

### P1 — production-grade
- **Payments recovery:** idempotency keys on checkout/PaymentIntent create; do not clear cart before payment intent exists (or allow resume); `POST /orders/:id/pay` to recreate PI; lock order rows for cancel/refund; real Stripe cancel/refund.
- **Query performance — 🟡 partly done:** ✅ public SSR reads now go through Next's Data Cache (`apiServerCached`, 60–300 s) + Vercel CDN `Cache-Control` headers, and `/sitemap.xml` is static hourly ISR backed by one lightweight `/products/sitemap` query (25 Dec) — the 9-call home fan-out and 18-call sitemap renders are cached. Remaining: collapse home's 8 parallel calls into one payload, replace `loadOrder` N+1 loops with `json_agg` joins (`GET /orders`, `/me/builds`, fulfilment queue), paginate all admin lists.
- **DB scaling:** document and test Supavisor session/transaction pooler options; keep `serializeSql` invariant; add staging plan to move off `max:1` queue if traffic grows.
- **Health & config:** `/health` performs `pingDb()`; validate env at boot (Zod); don't crash health when `DATABASE_URL` missing in non-critical routes.
- **Caching & regions:** move Vercel web functions to `sin1` (currently `iad1` while API is `sin1`/DB `ap-southeast-1` — adds TTFB); use `next: { revalidate }` / tags for catalog/merch data.
- **Observability:** structured request logs with request ids, Sentry (or equivalent) for web + API, Vercel Analytics, AI latency/cost logging, uptime checks.
- **Uploads:** `POST /uploads` → Supabase Storage bucket `product-images` (MIME/size/count validation, staff/manager/admin only), replace hotlinked reference images with licensed assets.
- **Realtime messaging:** decide host — Vercel serverless cannot hold Socket.IO; pragmatic path: polling/SSE notification feed + support inbox API, or move API to a long-lived Node host (Render/Railway/Fly) for Socket.IO.

### P2 — scale & polish
- Refresh-token rotation/token versioning, logout revocation, 2FA for admin, password strength checks, account sessions list.
- Stock reservation/inventory ledger, low-stock alerts, price history snapshots (also feeds future forecasting).
- Compare & wishlist tables/APIs; verified-purchase badges; product Q&A.
- Automated a11y (axe) + Lighthouse budgets in CI; bundle budget for 3D chunks; CSP/security headers on web; dependency audit/Dependabot/CodeQL.

---

## 6. QA, documentation & submission readiness

| Item | Status | Action |
|---|---|---|
| Unit tests | ✅ 46 tests | RigCheck C1–C12, partial builds, wattage/PSU, candidate compatibility, `describePart`, external storage rejection, deterministic builder, mock-eval gate (100% schema, ≥90% budget), catalog facets (14 tests), Google OAuth helpers (4 tests) |
| API integration tests | 🟡 local suite (39 checks) | Committed Vitest + Supertest against test DB for auth/authz matrix, cart/checkout/webhook idempotency, builds check/manual/add-to-cart; current endpoint suite lives outside the repo |
| E2E | 🟡 local Playwright (builder 46, catalog 37, auth/toasts, SEO checks) | Commit smoke flows into repo/CI: login → catalog → PDP → cart → checkout (mock) → order; Build Advisor; Manual builder; admin team create/deactivate |
| CI | ✅ core / 🟡 depth | `ci.yml` runs install → typecheck → web lint → unit tests (incl. mock eval gate) → build on push/PR to `main` and `production`, with concurrency cancellation. Remaining: API integration tests, committed Playwright job, eval artifact |
| AI evaluation | 🟡 real `gpt-6-luna` run done | Add latency/tokens/F1/error taxonomy, v2 prompt comparison, per-model table; keep generated report in docs |
| `docs/ARCHITECTURE.md` | ⛔ | As-built diagram (web/API/Vercel/Supabase/Stripe/OpenAI), auth, payments, RigCheck, data flow, failure modes |
| `docs/DEMO_SCRIPT.md` | ⛔ | 3-min live demo script: Build Advisor (BN/EN), Manual builder RigCheck, swap, add to cart, checkout → order/invoice, staff fulfilment, admin team/offers |
| `docs/DATA_SOURCES.md` | ⛔ | Research method, robots/rate limits, rewriting, image licensing status + attribution, price snapshots |
| `scripts/backup.ts` | ⛔ | Export schema + key tables (or pg_dump wrapper), restore runbook, documented Supabase backup/PITR |
| README | ✅ | Brand banner, live CI/stack badges, 7 live screenshots, feature tour (incl. SEO & Google OAuth), mermaid architecture, env table, API overview, AI eval summary, role matrix, roadmap and docs index. Public repo; live passwords are never published (seed scripts read `.env.local`) |
| Screenshots / slides / video | 🟡 | Live v2 home, catalog v3, PC Builder, shared build, PDP, Build Advisor and admin captured in `docs/screenshots/` + banner + `og-cover.jpg`/`logo.png`; still to capture staff queue, admin team, invoice; slide deck + demo video pending |
| Portfolio evidence pack | ⛔ | Case study linking artifacts: prompt/model matrix, eval report, error taxonomy, injection probes, `ai_runs` sample, latency/cost, clean-clone proof, contribution split |
| Repo hygiene | ✅ ~95% | **Public** (`Atik203/rigbd`) with 100% community health: description/topics/homepage, README + banner + badges, CODEOWNERS, Dependabot (minor/patch grouped), issue config, CITATION.cff, CI (typecheck/lint/46 tests/build), discussions enabled, secret scanning + push protection, Dependabot alerts/security updates, private vulnerability reporting. Public-launch security: demo passwords rotated, legacy staff deactivated, JWT secrets rotated, seeds env-only. Remaining: optional default branch → `production`, branch protection, social preview upload |

---

## 7. Beyond-parity ideas (differentiators)

1. **RigCheck as a service** — embeddable compatibility widget/API for BD PC communities & small shops; inbound distribution and portfolio evidence.
2. **Community build gallery** — public builds filtered by budget/use case with “Remix in builder” (UGC + long-tail SEO).
3. **Price history & drop alerts** — snapshot `products.price` on change; sparkline on PDP; email/notification alerts.
4. **Smart compare tray** — compare 2–4 products across any category using `spec_schema`, shareable URL.
5. **Verified reviews + Q&A** — purchase-gated reviews, “Was this helpful?”, seller (RigBd) replies.
6. **Bangla voice Build Advisor** — speech-to-text/text-to-speech with Banglish benchmarks and abstention eval.
7. **3D compatibility configurator** — extend Spec Bench into “will my GPU fit this case?” clearance animation using real specs.
8. **Bulk / corporate quote flow** — cart → request quote with company details and VAT fields (no tax engine needed for v1).
9. **Warranty & RMA tracking** — claim per order item with status timeline; builds trust after purchase.
10. **Post-course ML (gated, blueprint §15):** RAG “why this part?” over verified specs/reviews with citation faithfulness gate; learned builder ranker trained on swaps/checkout outcomes (offline NDCG gate); bounded support agent with typed tools + human approval. No ML claim without an eval artifact.

---

## 8. Suggested execution order

| Sprint | Theme | Exit criteria |
|---|---|---|
| **0 — Done / hotfix** (now) | `gpt-6-luna` fix + real eval; Stripe instant reconcile + hardened webhook/guards; single-vendor role migration + DB-checked auth; `/admin/users` + fulfilment queue; **zone delivery (Dhaka ৳80 / outside ৳130) + Cash on Delivery**; checkout v2, orders list & detail v2, **invoice PDF**, pay-again on pending orders, real Stripe refund/cancel; demo creds in `.env.local` | Verified locally (API + Playwright flows, invoice PDF) and deployed; prod smoke green |
| **1 — Flagship builder** ✅ | Manual PC Builder API (`check`, `parts`, `manual`, `duplicate`), `/pc-builder` UI with live RigCheck, wattage/budget, save/share/remix; `/account/builds`; public build page v2; Build Advisor v2 (prompt v2, structured outputs, rate limits, telemetry, richer swaps, manual handoff, eval v2); PDP pin links | Shipped & verified: API suite 39/39, Playwright 46/46, real `gpt-6-luna` eval 30/30 strict JSON schema, overflow audit 375–1440 px |
| **2 — Commerce completion** | Checkout payment-step polish + idempotency, 3DS/pending/failed presentation, dated order events (`order_events`), staff partial refunds + packing slip, returns/RMA flow, web functions in `sin1`, orders API N+1 fix | Paid/Pending/Failed states always clear; invoice + packing slip printable; cancellation/refund consistent across customer and staff flows |
| **3 — Ops & roles depth** | Audit log, permissions map, staff/manager page guards, admin order detail/notes, products edit + spec-schema form + image uploads, categories, reviews moderation, password reset, rate limiting, seed/admin credential hardening | Manager can edit a product with specs & image; every mutation audited; deactivated user loses access instantly; admin can create manager and they can log in |
| **4 — Trust, SEO & QA** | ✅ SEO shipped (`robots.ts`/`sitemap.ts`, metadata/OG/JSON-LD, noindex pages, deterministic sort); remaining: error/loading states, trust pages, account center, API integration tests + Playwright smoke in CI, docs (ARCHITECTURE, DEMO_SCRIPT, DATA_SOURCES), demo video/slides | CI includes lint + 46 unit tests (Vitest 5.1.2) + mock eval gate; SEO live; **pending:** Search Console submission (owner), error/loading states, trust pages, committed integration/E2E, docs pack, demo video/slides |
| **5 — Growth** | Messaging/support inbox (polling or long-lived host), price history/alerts, compare tray, wishlist, community builds, analytics dashboard, image licensing migration | Engagement + conversion surfaces live; image licensing risk closed |

---

## 9. Definition of done (every PR)

- `pnpm typecheck`, `pnpm --filter @rigbd/web lint`, `pnpm --filter @rigbd/api test`, `pnpm build` pass.
- UI changes verified at 375px and 1280px with `check_ui.mjs` (0 issues, 0px overflow, visible focus), light and dark themes where relevant.
- New APIs: Zod validation, role guard, ownership check, typed error codes, tests (once API test harness lands).
- DB changes: migration file + applied to hosted Supabase (`supabase db push --remote --yes`) + rollback note.
- Docs updated: `CHANGELOG.md`, `docs/PROMPTS.md` (if AI used), roadmap/blueprint status icons, README when commands/flows change.
- Commits in small chunks; push to `production` and keep `main` synced; verify Vercel deploys + production smoke.
