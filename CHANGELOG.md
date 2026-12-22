# Changelog

All notable changes to RigBd are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning aims to
follow [Semantic Versioning](https://semver.org/) once released.

## [Unreleased]

### Added — Google OAuth sign-in & registration (2026-12-23)

- **Continue with Google** on `/login` and `/register` (OAuth 2.0 Authorization Code flow, scopes `openid email profile`). Routes are served from the web origin through the existing `/api/*` rewrite so the httpOnly session cookie and OAuth state cookie live on the web origin: `GET /api/v1/auth/google/start?next=…` sets a signed state JWT + `rigbd_oauth_state` nonce cookie (httpOnly, SameSite=Lax, path-scoped, 10 min) and redirects to Google; `GET /api/v1/auth/google/callback` verifies state + nonce, exchanges the code server-to-server (`oauth2.googleapis.com/token`), reads the profile from `openidconnect.googleapis.com/v1/userinfo`, checks `email_verified`, links or creates the user, sets the normal session cookie and redirects to the sanitized `next` path.
- **Account linking & safety** — new Google users are created as `customer` with no local password (`password_hash` nullable); an existing account with the same verified Google email is linked automatically; a different linked `google_id` returns `google_conflict`; deactivated accounts get `google_disabled`; invalid/expired state or nonce returns `google_state`; invalid `next` values (absolute URLs, protocol-relative, CRLF) fall back to `/catalog`. Password login on a Google-only account returns a helpful generic message. OAuth failures redirect to `/login?error=google_*`, where the login/register pages show a friendly alert.
- **Schema & config** — migration `20261223180000_google_oauth.sql` (`users.google_id` + partial unique index, `password_hash` nullable); `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` env (documented in `.env.example` and README with exact redirect URIs + JS origins); unit tests for `sanitizeNextPath`, state signing/verification, auth URL building and redirect URI derivation (32 tests total).
- **Deployment** — Vercel `rigbd-api` production env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `WEB_ORIGIN=https://rigbd-web.vercel.app`. Redirect URIs to register in Google Cloud Console: `http://localhost:3000/api/v1/auth/google/callback` and `https://rigbd-web.vercel.app/api/v1/auth/google/callback`; authorized JavaScript origins: `http://localhost:3000`, `https://rigbd-web.vercel.app`.

### Added — Manual PC Builder + Build Advisor v2 (2026-12-23)

- **Manual PC Builder (`/pc-builder`)** — public, slot-by-slot PC builder: 8 component slots (Processor, Motherboard, RAM, Storage, Graphics Card, Power Supply, Case, CPU Cooler) with required/optional rules per use case, use-case selector and optional budget. Drafts persist in `localStorage` and `?parts=` in the URL, survive reload and sign-in (`next` carries the draft), and can be loaded via `?remix=<slug>` (from any saved/public build) or `?pin=<product-slug>` (from a product page). Sticky summary (desktop rail + mobile bottom bar) shows total, item count, budget gauge, estimated load watts, PSU target, RigCheck status, Save build, share/copy link, Add all to cart and a blocker explanation when incomplete.
- **Server-annotated part chooser** — modal dialog per slot with search, brand, sort, pagination, category-specific facets generated from real specs (socket, cores, TDP, RAM type, form factor, M.2, VRAM, length, wattage, efficiency, supported sockets…), **Compatible only** (default) and in-stock toggles. `POST /api/v1/builds/parts` annotates every candidate with `candidateCompatibility` (only conflicts introduced by the candidate), blocks incompatible parts with reasons and a "Why it fits" spec expander.
- **Structured RigCheck (`checkBuildDetailed`)** — C1–C12 as `pass / fail / pending / info` items with fixes, missing required parts, totals, estimated wattage `ceil((CPU + GPU TDP) × 1.4)`, GPU recommended PSU and PSU target. `validateBuild` is now a thin wrapper; external/portable USB drives are rejected as system storage (and filtered from the AI builder pool). New helpers: `candidateCompatibility`, `describePart`, `requiredCategories`, `estimateWattage`, `isInternalStorage`.
- **Builder APIs** — `POST /builds/check` (auth optional live check + `unavailableIds`), `POST /builds/parts` (chooser), `POST /builds/manual` (re-validates and saves `source='manual'` with no fake AI run), `POST /builds/:id/duplicate` (owner copy or public remix), richer `swap-options` (`why`, `totalAfter`, `overBudget`, `overBudgetBy`, 12 options), hardened `add-to-cart` (re-checks active/approved/stock and cart quantity). Saved builds and `/builds/:slug` now include a fresh `check` summary.
- **Migration `20261223160000_builder_v2.sql`** — `builds.source` (`ai|guided|manual`), `builds.pinned_product_id`, `ai_runs.user_id` + indexes; applied to hosted DB.
- **Build Advisor v2** — prompt v2 (`apps/api/src/ai/prompts/v2.ts`) with multi-use phrasing, peripheral/budget sanity rules, avoid-brands, form-factor synonyms, Bangla currency variants and injection resistance; strict `json_schema` structured outputs with `json_object` fallback; 25 s timeout; token usage captured. `POST /builds/extract` enforces 10 requests / 10 minutes and 60/day per user (429 `RATE_LIMITED`) and records `user_id`, token usage and latency in `ai_runs`; `POST /builds` derives model/prompt/source server-side from an owned `extractId` instead of trusting client fields.
- **Build Advisor v2 UI** — confidence bar, humanised missing-field labels, avoid-brands field, warnings-aware RigCheck badges, budget bar with over-budget state and remaining amount, image-rich swap list with "why" + price delta + disabled over-budget options, "Open in manual builder", public link copy, "Manage in My builds", prompt draft kept in sessionStorage across sign-in, and actions no longer blocked by the initial session probe.
- **My builds (`/account/builds`)** — signed-in build library with source filters, manual/AI badges, public/private status, itemized sheet, RigCheck summary, inline rename, add all to cart, remix in builder, view, make public/private, copy link, duplicate, two-step delete, and guest sign-in state.
- **Public build page v2 (`/build/[slug]`)** — server-rendered build sheet with images, price snapshot, budget progress, estimated load/PSU target, full RigCheck report, advisor notes, share/remix actions; owner can view private builds via forwarded cookies (guests get 404). Visitors get "Remix & add all to cart" (duplicates to their account then fills cart), owners get "Add all to cart", guests get sign-in with `next`.
- **Navigation & PDP** — PC Builder link in the header, mega-menu shortcuts, mobile menu, account menu; "Build around this part" on component PDPs (pins the product via `?pin=` and switches to Gaming for GPUs); spec-story CTA now offers manual + AI build paths.
- **Evaluation v2** — eval harness now records latency p50/p95, token usage, schema validity, brand precision/recall/F1 and an error taxonomy; gates on ≥90% budget and 100% schema. Real `gpt-6-luna` run (prompt v2, 30 scenarios): budget 100% (28/28), primary use 100% (29/29), brand P/R/F1 100%, clarification 100% (2/2), Bangla/Banglish 100% (5/5), schema 100% (30/30, all `json_schema`), latency p50 1,548 ms / p95 3,110 ms, avg 2,055 tokens. Mock eval gate added to `pnpm test` (28 tests total).
- **Verification** — API endpoint suite 39/39, Playwright E2E 46/46 (guest build → chooser → blocked incompatible board → login-preserved draft → save/share/copy link → add to cart → My builds rename/duplicate/remix → public page + visitor remix → private visibility → advisor extract/build/swap/manual handoff → PDP pin → mobile 375 px), overflow audit across 375–1440 px, typecheck/lint/tests/build pass.

### Changed — Repository presentation & open-source polish (2026-12-23)

- **README rebuilt for GitHub** — brand banner, shields badges (live demo, CI, MIT, stack), fresh screenshots captured from the live deployment (`docs/screenshots/`), feature tour, Mermaid architecture diagram, tech-stack table, annotated repo layout, and accurate getting-started, environment, demo-account, API, role, testing, deployment, roadmap and docs sections plus an AI evaluation summary. Live demo passwords are no longer printed in the README — local defaults live in `.env.example` and real credentials in gitignored `.env.local`.
- **Community & GitHub configuration** — added `.github/CODEOWNERS`, Dependabot (pnpm workspace + GitHub Actions), issue-template `config.yml` with contact links, and `CITATION.cff`; refreshed `CONTRIBUTING.md` and `SECURITY.md` branch/verification wording; added `package.json` metadata (`description`, `version`, `license`, `repository`, `homepage`, `engines`, `test` script).
- **CI** — workflow now runs `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build` on pushes to `main`/`production` and on pull requests, with concurrency cancellation and read-only permissions.
- **Hygiene** — removed tracked `scripts/research/__pycache__/*.pyc` files and ignored Python caches; fixed the `.env.example` header; updated GitHub repo description and topics.

### Added - Zone delivery + Cash on Delivery, checkout/orders v2, invoice PDF & Stripe hardening (2026-12-23)

- **Delivery zones & Cash on Delivery** — migration `20261223140000_delivery_zones_cod.sql` adds `orders.delivery_zone` (`inside_dhaka` / `outside_dhaka`) and `orders.payment_method` (`online` / `cod`). Delivery is **৳80 inside Dhaka, ৳130 outside Dhaka** (free-delivery threshold retired; cart zone toggle + `?zone=` handoff). Checkout offers **Cash on Delivery** (default) or **Pay online (card via Stripe)**; COD orders are created unpaid with provider `cod`, skip PaymentIntent, and are auto-marked paid when the staff fulfilment status reaches delivered. Cart/checkout/home/PDP/footer/banner copy updated.
- **Checkout v2** — rewritten `/checkout`: accessible `<form>`, saved/new address with visible labels, district select + auto zone inference, phone/postcode inputs, delivery-area radios with fees, payment-method choice, sticky order summary, login/loading/empty/error states, online payment step with order summary retained.
- **Orders & order detail v2** — `/orders` rebuilt with filter tabs (All/Active/Delivered/Cancelled), item thumbnails, payment/fulfilment badges (COD aware), invoice buttons, loading/empty/error states. `/orders/[id]` rebuilt with step timeline, courier/tracking card, COD + delivery-zone summary, delivery address, placed/success banners, cancel confirmation panel, **Buy again**, and skip-to-payment edge-case guards. Cancelled orders no longer show a perpetual "Confirming your payment with Stripe…" banner; polling is limited to active unpaid online orders (~15s) and unpaid orders show **Pay now**.
- **Invoice PDF** — `GET /api/v1/orders/:id/invoice` (owner/team) generates an A4 invoice with `pdf-lib` (order number, issued date, payment/COD status stamp, bill-to/deliver-to, delivery zone, item table with wrapping, subtotal/delivery/total, fulfilment/tracking, page numbers; BDT amounts, CANCELLED/PAID/COD stamps). Download buttons on order detail and orders list.
- **Pay again for pending orders** — `POST /api/v1/orders/:id/pay` resumes an unpaid online order: reuses the existing Stripe PaymentIntent when still payable, reconciles an already-succeeded intent, or creates a fresh one. Order detail opens an inline **Pay now** panel with Stripe PaymentElement (or mock confirm); header + summary CTAs.
- **Stripe hardening** — payment mode fails closed in production (no silent mock fallback); webhook wrapped in try/catch (500 → Stripe retry) and verifies order ref, amount and currency before marking paid; cancelled orders are never marked paid (`confirmOrderPaid` guard); open PaymentIntent is cancelled when an unpaid order is cancelled; paid Stripe orders get a real refund on customer cancel (refund failure aborts cancellation); mock confirmation blocked for COD; Stripe form handles network exceptions without sticking in "Processing…".
- **Fulfilment** — staff queue now shows COD collect-on-delivery labels, delivery zone, ship-to details; online orders cannot be confirmed before payment; cancelling all shipments cancels the open Stripe intent; delivered COD orders flip to paid automatically.

### Changed — Single-vendor correction, team roles, Build Advisor model & payment sync (2026-12-23)

- **Single-vendor scope** — RigBd is one company (StarTech model), not a marketplace. Retired the external `seller` role and all seller surfaces: removed `Sell on RigBd` links, seller apply/orders pages (`/seller/*` redirect), `/admin/sellers` (redirects to `/admin/users`), seller APIs, "Sold by {shop}" copy (now "Sold and shipped by RigBd") and per-seller delivery (flat ৳60 below ৳50,000, free at/above). Seeded banner copy updated in DB.
- **Roles & team management** — migration `20261223120000_single_vendor_roles.sql` sets `users.role` to `customer / staff / manager / admin` (existing seller users → staff). `requireAuth` now reloads role + `is_active` from the database on every request so deactivation and role changes apply immediately. New admin-only APIs (`GET/POST/PATCH /admin/users`, reset password) and `/admin/users` "Team & roles" page: admins create staff/manager/admin accounts, change roles, deactivate/reactivate, reset passwords; guards for self-change and last active admin.
- **Internal console** — role-filtered console nav; staff land on `/admin/orders`, a new **Orders & fulfilment** workspace (all RigBd shipments, valid status transitions, tracking required to ship, cancel & restock, ship-to details, filters/search) backed by `GET /admin/fulfilment` and `PATCH /admin/fulfilment/:id/status`; managers get dashboard/products/offers/banners/orders; admins also get Team & roles. `seed:team` adds demo manager/staff accounts; `.env.local` lists demo credentials per role as `DEMO_*` keys.
- **Build Advisor model** — provider now supports modern OpenAI models: sends `max_completion_tokens` and omits fixed temperature for gpt-5+/gpt-6/o-series; default model `gpt-6-luna`, production Vercel env updated. UI no longer shows raw vendor model names; private share link only appears when a build is public; add-to-cart syncs the header badge and guards double submits; guest login keeps `next=/build-advisor`.
- **AI evaluation** — `eval:ai` now loads `.env.local` (previously silently ran the mock provider) and was executed against the real `gpt-6-luna` model: 30 scenarios — budget 100% (28/28), primary use 97% (28/29), Bangla/Banglish budget 100% (5/5); report regenerated in `docs/ai-evaluation.md`.
- **Faster payment confirmation** — new `POST /orders/:id/sync-payment` reconciles a Stripe PaymentIntent server-side immediately (amount/currency/metadata checks) and returns the updated order; Stripe form waits at most 2.5s for reconcile then navigates; order page polls while an unpaid Stripe order is confirming and shows a status banner instead of appearing stuck on "unpaid". Stripe Elements appearance aligned with RigBd colours.
- **Docs** — `docs/PROJECT_BLUEPRINT.md` rewritten with a status icon legend (✅ 🟡 ⛔ 🔁 🧭), single-vendor correction, as-built architecture/Data/API tables and status per section; new `ROADMAP.md` with the StarTech-style Manual PC Builder + Build Advisor v2 plan, RBAC/ops depth, page-by-page polish map, backend backlog, QA/docs checklist and sprint plan. README, AGENTS and `.env.example` updated (single-vendor roles, demo accounts, `API_INTERNAL_URL`, `gpt-6-luna`).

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
