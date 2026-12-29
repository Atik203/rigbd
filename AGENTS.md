# AGENTS.md — RigBd agent & contributor guide

> Read this first. RigBd is a public repository — never commit secrets, real
> passwords or unlicensed assets. Keep changes small, verify before claiming
> done, and update the docs that describe what you changed.

## Mission

RigBd is a single-vendor tech store and custom PC builder for Bangladesh:
Next.js 16 storefront, Express 4 API, Supabase Postgres, Stripe test-mode
payments, Google OAuth, and OpenAI for exactly one step — extracting structured
intent for the **AI Build Advisor**. A deterministic builder and the **RigCheck**
engine turn that intent (or a manual selection in `/pc-builder`) into a
compatible build. Compatibility, pricing, stock, checkout and permissions are
always server-authoritative code.

## Current state (30 Dec 2026)

- **Live:** web <https://rigbd-web.vercel.app/> · API `rigbd-api.vercel.app` ·
  repo `Atik203/rigbd` is **public**. Overall blueprint completion **~86%**
  (`docs/PROJECT_BLUEPRINT.md`); remaining work in `ROADMAP.md`.
- **Single vendor:** roles are `customer / staff / manager / admin`. Admins
  manage accounts at `/admin/users`; every request reloads `role` + `is_active`.
  Legacy `sellers` rows stay as hidden internal inventory groups (cleanup in
  ROADMAP). Legacy `/seller/*` and `/admin/sellers` redirect.
- **Builders:** Manual PC Builder (`/pc-builder`, `/account/builds`,
  `/build/[slug]`) and Build Advisor v2 share `checkBuildDetailed` (C1–C12) and
  `/api/v1/builds/check|parts|manual`. Prompt v2 + strict `json_schema` +
  rate limits (10/10 min, 60/day) + token telemetry + eval v2 (30/30, 100%
  budget/use/schema, p50 1,548 ms). Migration `20261223160000_builder_v2.sql`.
  RAM & storage accept up to 4 entries each (`MAX_MULTI`): `build_items.position`
  orders them, `BuildParts.extraRam` / `extraStorage` hold the extras, C2 checks
  every kit's type and C9 counts M.2 slots / SATA ports; `/builds/parts` takes
  `mode` (`replace|add`) + `slotIndex`. Keep `/builds/check|parts|manual` payloads
  accepting both UUID and UUID[] for `ram`/`storage`, and keep `?parts=` parsing
  for both legacy positional and keyed multi forms.
- **Commerce:** zones Inside Dhaka ৳80 / Outside ৳130, Cash on Delivery or
  Stripe, checkout/orders v2, PDF invoice, Pay-now retry (unpaid **and failed**
  orders), fail-closed `PAYMENT_PROVIDER`, signed webhook checks with
  `webhook_events` dedupe (`succeeded` / `payment_failed` / `charge.refunded`),
  Stripe 10 s timeout + 1 retry, **checkout `Idempotency-Key`** replay, real
  full/partial refunds + `refunds` ledger. **Wave 2A (30 Dec):** `order_events`
  dated history (+ internal notes), single-query order hydration (no N+1),
  returns/RMA (`return_requests`, `/admin/returns`: approve/reject/receive/
  refund), staff partial refunds (`/admin/orders/:id/refunds`), admin order
  detail/notes APIs. Migrations applied through
  `20261230200000_order_events_refunds_returns.sql`.
- **Catalog & UX:** 1,655 active products across 20 departments, catalog v3
  facets (`GET /catalog/facets`), redesign v2 (3D hero, PDP Spec Bench),
  Sonner toasts, reviews.
- **SEO:** `lib/seo.ts`, `app/robots.ts` (static), `app/sitemap.ts` (static
  hourly ISR, 1,679 URLs via `GET /products/sitemap`), canonical/OG/Twitter,
  JSON-LD, `noindex` layouts for auth/cart/checkout/orders (account/admin too).
- **Caching (cost control):** public SSR reads use `apiServerCached()` (Next
  Data Cache, 30–300 s); private reads use `apiServer()` (`no-store`); public
  API GETs call `cachePublic(res, sMaxAge)` for Vercel CDN headers.
- **Security:** production demo passwords and `JWT_SECRET` /
  `JWT_REFRESH_SECRET` rotated 23 Dec 2026; legacy `seller1..4` inactive.
  Wave 1 (30 Dec 2026): per-request nonce CSP + security headers
  (`apps/web/proxy.ts`, `next.config.ts`), restricted `next/image` hosts, API
  request ids + sanitized 5xx errors, verified-purchase reviews (one per
  user/product), `ALLOW_DEMO_SEED` seed guard, CodeQL workflow. GitHub secret
  scanning + push protection, Dependabot security updates, private
  vulnerability reporting; Vitest 5.1.2 with 0 open Dependabot alerts.
- **Deploy:** Vercel `rigbd-web` + `rigbd-api` build **only** from `production`;
  preview deployments are disabled (`previewDeploymentsDisabled: true`) so
  `main` and Dependabot pushes never create Vercel builds. `main` mirrors
  `production` for CI. `production` is protected (required CI check
  `typecheck-build`, no force-push or deletion, enforced for admins).
- **Phases 0–3 live:** monorepo + 9 migrations, 1,655 SKUs, COD/Stripe, PDF
  invoices, Google OAuth (real sign-in linked), admin + fulfilment + returns
  console, both builders (RAM/storage up to 4 entries each), real-model eval in
  `docs/ai-evaluation.md`.

## Hard rules

1. **AI boundary:** the LLM only parses free text into intent JSON. It must
   never see the catalog, select products, set prices or write to the DB.
   Deterministic builder + RigCheck select and prove compatibility. Guided form
   and manual builder work with zero AI.
2. **Single-vendor only:** no seller role, shop pages, payouts or multi-seller
   delivery. Internal roles are `staff`, `manager`, `admin`.
3. **Data honesty:** never invent spec values, prices or stock. If unverified,
   flag it. Never republish scraped marketing copy or images; facts may be
   collected politely (robots + rate limits), expression stays ours.
4. **Database:** schema changes are SQL migrations in `supabase/migrations/`.
   Hosted Supabase mutations need explicit user approval (`--yes`). Keep RLS on
   with no public policies; the API is the only data door.
5. **Secrets & seeds:** never hardcode credentials or commit `.env.local`. Seed
   scripts read `DEMO_*_PASSWORD` from env and refuse to run unless
   `ALLOW_DEMO_SEED=true` is set explicitly for that command. `.env.example`
   holds placeholders only.
6. **Verify before claiming done:** run the checks below and report exact
   results; record failures honestly.
7. **Keep docs current:** update `CHANGELOG.md`, `docs/PROMPTS.md` whenever AI
   helped, and `README.md` / `ROADMAP.md` / `docs/PROJECT_BLUEPRINT.md` when
   routes, flows, statuses or completion percentages change.

## Stack and repository map

```text
apps/web/            Next.js 16 App Router · React 19 · TS strict · Tailwind v4
  app/               pages (home, catalog, products, builders, cart, checkout, orders, account, admin)
                     + robots.ts, sitemap.ts (SEO/ISR)
  components/        header, home, PDP/Spec Bench, catalog filters, builder, admin shell, ui primitives
  lib/               api.ts (apiServer / apiServerCached / apiClient), catalog-filters, pdp/*, seo.ts, format
  lib/server/        header-data.ts (user-aware chrome), nonce.ts (CSP nonce for JSON-LD)
  proxy.ts           per-request nonce CSP for HTML documents (Next 16 proxy)
  next.config.ts     security headers + next/image host allowlist
apps/api/            Express 4 + TS on Vercel serverless (sin1)
  src/routes.ts      all /api/v1 routes, ok/fail envelope, cachePublic
  src/http.ts        x-request-id context helper
  src/index.ts       middleware, JSON limit, sanitized errorHandler
  src/auth.ts        bcrypt + JWT cookie + requireAuth/requireRole (DB-checked)
  src/catalog-facets.ts  facet engine + spec filter parsing (pure, tested)
  src/builds/        rigcheck.ts, builder.ts, tests
  src/ai/            provider.ts, prompts/v1.ts, v2.ts, eval.ts
  src/payments.ts    Stripe + COD provider, signed webhook + event dedupe, reconcile, refunds
  src/order-events.ts   recordOrderEvent() dated order history writer
  src/orders-helpers.ts pure return-workflow + refund money helpers (tested)
  src/invoice.ts     pdf-lib invoice
  src/google-oauth.ts OAuth helpers
  src/seed/          catalog, merch, team seeds (env-driven passwords; guard.ts ALLOW_DEMO_SEED)
packages/shared/     Zod schemas + ApiResult types (@rigbd/shared)
supabase/            config + migrations/ (hosted only; no Docker locally)
research/            research summaries + published seed catalog; scripts/research/ collectors
docs/                ARCHITECTURE.md, PROJECT_BLUEPRINT.md, PROMPTS.md, ai-evaluation.md,
                     DEMO_SCRIPT.md, DATA_SOURCES.md, screenshots/, assets/
.github/             CI (typecheck → lint → test → build), CodeQL, Dependabot, templates, CODEOWNERS
```

## Commands

| Task | Command |
|---|---|
| Install | `pnpm install` |
| Dev API / web | `pnpm dev:api` (4000, `tsx watch`) / `pnpm dev:web` (3000) |
| Typecheck (all) | `pnpm typecheck` |
| Web lint | `pnpm --filter @rigbd/web lint` |
| Unit tests | `pnpm test` (Vitest, 63 tests) |
| Production build | `pnpm build` |
| AI eval (real model) | `pnpm --filter @rigbd/api eval:ai` (writes `docs/ai-evaluation.md`) |
| Catalog seed | `$env:ALLOW_DEMO_SEED='true'; pnpm seed` (bash: `ALLOW_DEMO_SEED=true pnpm seed`) |
| Team seed | `$env:ALLOW_DEMO_SEED='true'; pnpm --filter @rigbd/api seed:team` |
| Merch seed | `pnpm --filter @rigbd/api seed:merch` |
| Migration push | `$env:SUPABASE_DB_PASSWORD=$PW; supabase db push --remote --password $PW --yes` |
| Offline API | `$env:LLM_PROVIDER='mock'; pnpm --filter @rigbd/api exec tsx src/index.ts` |

## Architecture invariants

- **API contract:** REST under `/api/v1`; responses `{ ok: true, data }` or
  `{ ok: false, error: { code, message } }`; validate inputs with Zod (shared
  schemas in `@rigbd/shared`); every response carries `x-request-id`
  (`apps/api/src/http.ts`); 5xx returns a generic message + `requestId` and logs
  details server-side — never leak raw DB/Stripe errors.
- **Web security:** `apps/web/proxy.ts` sets a per-request nonce CSP for HTML
  (scripts: nonce + `strict-dynamic` + Stripe.js; frames/connect Stripe; images
  `https:` for reference photos); `next.config.ts` sets nosniff, X-Frame-Options
  DENY, Referrer-Policy and Permissions-Policy. Every inline script (theme init
  in `app/layout.tsx`, JSON-LD via `getNonce()`) needs the nonce. `next/image`
  allows only the catalog's 7 retailer hosts + `*.supabase.co` — extend the
  allowlist in `next.config.ts` when a host is added, never use `**`. Reviews
  require a delivered, non-refunded purchase and are one per user/product.
- **Database:** hosted Supabase only. `apps/api/src/db.ts` uses postgres.js
  `max: 1` + `serializeSql()` for Supavisor's transaction pooler — keep it.
  Payment/order/stock writes are transactional. `loadOrder` currently has N+1
  queries (fix on roadmap).
- **Auth:** httpOnly JWT cookie (`rigbd_token`); Google OAuth runs through the
  web origin (`/auth/google/start` → `/auth/google/callback`) with signed state
  (10 min) + nonce cookie, `openid email profile`, `email_verified`, link by
  `google_id` then lower(email). Same-email unverified/conflict/deactivated
  cases redirect to `/login?error=google_*`. Web login/register must keep
  `next` safe (`sanitizeNextPath`).
- **Payments:** production throws unless `PAYMENT_PROVIDER` is explicit; `mock`
  only when explicitly selected. Webhook is raw-body signature verified,
  deduplicated in `webhook_events` (delete the row if handling fails so Stripe
  retries) and checks `metadata.order_id`, `payment_ref`, amount and currency.
  Cancelled orders are never marked paid. COD auto-marks paid on delivery.
- **Orders, returns & refunds:** checkout accepts `Idempotency-Key` (unique per
  user) and replays the same order. Every customer-visible/internal order action
  appends an `order_events` row inside the transaction (`recordOrderEvent`);
  `visibility = 'internal'` events (staff notes, provider notices) must never be
  returned to customers. Refunds only go through `performRefund` (validates the
  `refunds` ledger balance, calls Stripe first with an idempotency key, then
  writes the ledger and marks the order `refunded` only when the total is
  covered). Return transitions live in `RETURN_TRANSITIONS`
  (`orders-helpers.ts`) — update helpers + tests together. `decorateOrders()` /
  `loadOrder()` hydrate orders in a fixed number of queries; don't reintroduce
  per-order loops.
- **Rate limiting:** new DB-backed authenticated routes must use a CodeQL-recognized
  limiter (`express-rate-limit` called directly in `routes.ts` **before**
  `requireAuth`/`requireRole` so the auth lookup is covered too — e.g.
  `returnRequestLimiter` 20 / 10 min, `teamOrderActionLimiter` 120 / min per
  client IP; `index.ts` sets `trust proxy` = 1), otherwise the PR CodeQL check
  fails on `js/missing-rate-limiting`. Existing legacy routes still have
  baseline alerts (Wave 2B).
- **AI:** `gpt-6-luna` via raw `fetch`; send `max_completion_tokens` and omit
  fixed `temperature` for modern model families. `LLM_PROVIDER=mock` for
  dev/CI. Model and prompt version are attributed server-side; never trust
  client-supplied model/version.
- **Builders:** `checkBuildDetailed` in `rigcheck.ts` is the single source of
  truth; `validateBuild` wraps it. Candidate parts are annotated server-side
  with `candidateCompatibility`. External/portable USB drives are rejected as
  system storage. `POST /builds/manual` re-validates before saving.
- **Caching rules:** public SSR reads must use `apiServerCached()` with a
  deliberate `revalidate`; user-specific reads (session, cart, orders, admin,
  private builds) must use `apiServer()` (`no-store`). Public API GETs call
  `cachePublic(res, sMaxAge, swr)` — never on auth/cart/orders or 4xx/5xx.
  Register `/api/v1/products/sitemap` before `/products/:slug`. `/sitemap.xml`
  must build as static ISR: do not add `cookies()` or `no-store` fetches to it.
  Web and API build in parallel — after adding an API endpoint consumed by
  `sitemap.ts`, deploy the API first or redeploy web.
- **SEO rules:** every new public page sets `alternates.canonical` + OG/Twitter
  metadata; use `jsonLdString()` for structured data; private/transactional
  pages stay `noindex, nofollow`. `NEXT_PUBLIC_SITE_URL` overrides the origin.
- **Deploy:** `production` is protected (required `typecheck-build` CI check,
  no force-push/deletion, enforced for admins), so releases go through a PR:
  push a feature branch, open a PR to `production`, wait for `typecheck-build`
  (and CodeQL) to pass, merge, then fast-forward `main` (`git push
  origin production:main`) and keep local `main` synced. Direct pushes to
  `production` are rejected by design. Never re-enable preview deployments on
  Vercel for this repo; fix forward with normal commits instead of rewriting
  deployed history.
- **UI:** reuse the "solder-mask & silkscreen" tokens and `components/ui`
  primitives; verify 375 px and 1280 px (no overflow, visible focus);
  light/dark themes; respect `prefers-reduced-motion`; use Sonner toasts for
  action feedback, inline notices for errors that need persistence.

## Where to change what

| Area | Primary files |
|---|---|
| Auth / OAuth / addresses | `apps/api/src/auth.ts`, `google-oauth.ts`, `routes.ts` · `apps/web/app/login|register`, `lib/api.ts` |
| Catalog / facets / search | `apps/api/src/routes.ts`, `catalog-facets.ts` · `apps/web/app/catalog`, `components/catalog/*`, `components/header/search-box.tsx`, `lib/catalog-filters.ts` |
| Product detail / Spec Bench | `apps/web/app/products/[slug]/page.tsx`, `components/pdp/*`, `lib/pdp/*` |
| Cart / checkout / orders | `apps/web/app/cart|checkout|orders`, `components/*cart*`, `components/stripe-payment-form.tsx` · API routes + `payments.ts`, `order-events.ts`, `orders-helpers.ts`, `invoice.ts` |
| Returns & refunds | `apps/web/app/admin/returns/page.tsx`, order page `Returns & refunds` / `Order history` sections · API `POST /orders/:id/returns`, `/admin/returns*`, `/admin/orders/:id/{refunds,notes}` |
| Build Advisor + manual builder | `apps/api/src/builds/*`, `ai/*`, `routes.ts` · `apps/web/app/build-advisor|pc-builder|account/builds|build/[slug]`, `components/builder/*`, `lib/builder.ts` |
| Admin / fulfilment / team | `apps/web/app/admin/*`, `components/admin/*` · API `/admin/*` routes |
| SEO / caching / sitemap | `apps/web/lib/seo.ts`, `app/robots.ts`, `app/sitemap.ts`, `lib/api.ts`, `lib/server/header-data.ts` · `routes.ts` `cachePublic` |
| Security headers / CSP / image hosts | `apps/web/proxy.ts`, `next.config.ts`, `app/layout.tsx`, `lib/server/nonce.ts` · API `src/http.ts`, `src/index.ts` |
| Seeds / migrations | `apps/api/src/seed/*` (`guard.ts`), `supabase/migrations/*`, `research/raw/seed_catalog_v3.json` |

## Prompt workflow (refine → execute → log)

When the owner gives a rough prompt: (1) silently refine it into a precise
prompt (goal, context, constraints, deliverables, acceptance criteria,
verification); (2) execute the refined version; (3) log the refined prompt and
its outcome in the `## Prompt log` table of `docs/PROMPTS.md`.

`docs/PROMPTS.md` also holds the **Enhanced prompt library** — the owner's short
asks rewritten as expert-level reusable prompts with outcomes (GED 1005
deliverable). Keep it updated when the owner supplies a new short ask; never
include secrets or live passwords.

## Verification and release checklist

1. `pnpm typecheck`, `pnpm --filter @rigbd/web lint`, `pnpm test` (expect 63/63),
   `pnpm build`. For sitemap/caching changes also verify the build route table
   shows `○ /sitemap.xml` with 1,679 `<loc>` entries.
2. UI: check 375 px and 1280 px (overflow, focus, light/dark where relevant);
   after header/CSP changes confirm scripts have nonces and the browser console
   shows zero CSP violations (including Stripe Payment Element on an order).
3. Local API smoke when routes change (`curl`/Node probes); for cached routes
   confirm `Cache-Control` on public GETs and none on auth/404s; 5xx bodies must
   not contain raw error text.
4. Commit in focused conventional commits on a feature branch; open a PR to
   `production`, wait for `typecheck-build` + CodeQL, merge; update local
   `production`, fast-forward `main` and push `production:main`.
5. Wait for GitHub CI (green on both branches) and Vercel production
   deployments (only `production` branch). Run production smoke — home/catalog/
   PDP/404/builders, `/robots.txt`, `/sitemap.xml` (1,679 URLs, PRERENDER/HIT),
   API sitemap index, auth guards, SEO 27/27, security 15/15, cache 19/19 as
   applicable.
6. Report deployed commit, check numbers and anything pending.

## Context economy

- Prefer pointers and summaries over loading large files. `ROADMAP.md` is the
  backlog; `docs/ARCHITECTURE.md` is the as-built reference; this file is the
  operating guide.
- Filter large JSON/seed data in code (`scripts/research/`, SQL queries) rather
  than pasting dumps. Reuse existing modules (`packages/shared`, `components/ui`,
  `lib/api.ts`) before adding new ones.
- Never print secrets from `.env.local`; read only the keys you need in code
  and keep credentials out of logs, docs and commits.
- Known gaps to start from are listed in `ROADMAP.md` §3 (commerce completion,
  ops/security depth, CI depth, then growth).
