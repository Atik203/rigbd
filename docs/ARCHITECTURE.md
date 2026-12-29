# RigBd — Architecture

> As-built reference for the live system (updated 25 Dec 2026).
> Product scope & status: [PROJECT_BLUEPRINT.md](PROJECT_BLUEPRINT.md) · backlog: [ROADMAP.md](../ROADMAP.md) · prompts: [PROMPTS.md](PROMPTS.md)

## 1. System at a glance

RigBd is a single-vendor tech store and custom PC builder for Bangladesh. A
Next.js storefront (`rigbd-web`) talks to one Express API (`rigbd-api`), which
is the only service that touches Supabase Postgres. Payments run through Stripe
(test mode) plus Cash on Delivery; sign-in uses email + password or Google
OAuth; OpenAI is used for exactly one step — turning a free-text PC request into
structured intent.

```mermaid
flowchart LR
  B["Browser"] --> W["rigbd-web · Next.js 16<br/>SSR + /api/* rewrite"]
  W -->|"cached public reads / no-store private reads"| A["rigbd-api · Express 4<br/>Vercel function · sin1"]
  B -->|"/api/v1/* same-origin"| W
  A -->|"postgres.js · serialized queue"| DB[("Supabase Postgres<br/>RLS on · no public policies")]
  A -->|"intent only · strict JSON"| O["OpenAI gpt-6-luna"]
  A -->|"PaymentIntents · webhook · refunds"| S["Stripe"]
  S -->|"signed webhook"| A
  A -->|"state + code exchange"| G["Google OAuth"]
  A -.->|"planned: licensed uploads"| ST[("Supabase Storage")]
```

**Design principles**

1. **One seller.** RigBd owns all inventory. There are no seller accounts,
   payouts or shop pages.
2. **Server-authoritative commerce.** Prices, stock, delivery fees, totals,
   compatibility and permissions are computed in the API, never trusted from
   the client.
3. **Narrow AI boundary.** The model extracts intent only; deterministic code
   selects parts, proves compatibility and writes to the database.
4. **Cache public data, never private data.** Catalog content is cached at the
   CDN and in Next's Data Cache; session, cart, orders, admin and private
   builds are always `no-store`.
5. **Production-only deploys.** Only the `production` branch builds on Vercel;
   `main` mirrors it and runs CI.

## 2. Components

### 2.1 Web app (`apps/web`)

| Concern | Implementation |
|---|---|
| Framework | Next.js 16 App Router · React 19 · TypeScript strict · Tailwind CSS v4 |
| Rendering | Server components fetch from the API. The root header is user-aware (`getHeaderData()` reads cookies), so pages render dynamically per request; API calls inside them are cached individually. |
| Public data | `apiServerCached(path, { revalidate })` in `lib/api.ts` → Next Data Cache (`next: { revalidate }`) for 30–300 s |
| Private data | `apiServer()` (`cache: "no-store"`) for session, cart, orders, admin, private builds |
| Browser API calls | `apiClient()` to same-origin `/api/v1/*`; `next.config.ts` rewrites to `API_INTERNAL_URL` |
| Security headers & CSP | `apps/web/proxy.ts` (Next 16 proxy convention) issues a per-request nonce CSP for HTML: `script-src` nonce + `strict-dynamic` + Stripe.js (dev adds `unsafe-eval`), `frame-src`/`connect-src` Stripe, `frame-ancestors 'none'`, `object-src 'none'`. The matcher skips `/api`, `_next/*`, `robots.txt`, `sitemap.xml` and static files, so static ISR caching is unaffected. `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` and `Permissions-Policy` globally. Inline scripts carry the nonce: theme bootstrap in `app/layout.tsx`, JSON-LD via `getNonce()` (`lib/server/nonce.ts`). |
| Images | Product photos from the 7 hotlinked retailer hosts (`www.startech.com.bd`, `gadgetnovabd.com`, `www.techlandbd.com`, `www.ryans.com`, `vibegaming.com.bd`, `techdiversitybd.com`, `ggezgadgets.com`) render `unoptimized` (browser loads them directly) so the Vercel Hobby image-optimization quota is never consumed; licensed `*.supabase.co` / same-origin assets still go through `next/image` (remotePatterns allowlist = those 7 hosts + `*.supabase.co`). CSP `img-src` allows `https:` for the same reference photos. (30 Dec: `/_next/image` had started returning 402 `OPTIMIZED_IMAGE_REQUEST_PAYMENT_REQUIRED` after the Hobby quota ran out, which is why hotlinks bypass the optimizer.) |
| Public routes | `/`, `/catalog`, `/products/[slug]`, `/pc-builder`, `/build-advisor`, `/build/[slug]`, `/login`, `/register` |
| Private routes | `/cart`, `/checkout`, `/orders`, `/orders/[id]`, `/account/builds`, `/admin/*` |
| SEO | `app/robots.ts` (static), `app/sitemap.ts` (static ISR, hourly, 1,679 URLs), `lib/seo.ts` (canonical, OG/Twitter, JSON-LD builders), noindex layouts for auth/cart/checkout/orders/account/admin |
| UI system | In-house "solder-mask & silkscreen" tokens, primitives in `components/ui`, Sonner toaster, lazy 3D hero and Spec Bench (three.js / react-three-fiber with SVG fallback) |

`app/sitemap.ts` reads products from `GET /api/v1/products/sitemap` (one query)
and departments from `GET /api/v1/categories`, both with `revalidate: 3600`.
Because the route uses no cookies or dynamic APIs, Next prerenders it
(`○ /sitemap.xml`, 1h). If the API is unreachable at build time it degrades to
the static + department entries; the next hourly revalidation fills products.

### 2.2 API (`apps/api`)

A single Express 4 app bundled as one Vercel serverless function
(`api/index.ts`; `vercel.json`: region `sin1`, `maxDuration: 30`, all paths
rewritten to `/api`).

| Module | Responsibility |
|---|---|
| `routes.ts` | Versioned REST endpoints under `/api/v1` — auth, profile/addresses, catalog, facets, cart, checkout, orders, builds, admin; `ok()` / `fail()` envelope, Zod validation, `cachePublic()` helper |
| `http.ts` | `requestContext` middleware: generates a UUID per request, echoes it as `x-request-id`, exposes `requestIdOf(res)` for logs/errors |
| `index.ts` | `x-powered-by` off, request context, helmet, strict CORS, Stripe webhook (raw body), `express.json({ limit: "100kb" })`, `errorHandler` |
| `auth.ts` | bcrypt hashing (cost 12), JWT issue/verify, httpOnly cookie, `requireAuth` / `requireRole` (reloads `role` + `is_active` from DB every request) |
| `google-oauth.ts` | Authorization Code flow helpers: signed state JWT (10 min), nonce cookie, redirect URI, safe `next` path |
| `db.ts` | postgres.js client (`max: 1`) + `serializeSql()` queue for Supavisor's transaction pooler |
| `catalog-facets.ts` | Pure facet engine: department-scoped brands, spec buckets, price/rating/availability, disjunctive counts, spec filter parsing + matching |
| `builds/rigcheck.ts` | Compatibility engine: `checkBuildDetailed` (C1–C12 structured checks, wattage, PSU target), `candidateCompatibility`, `describePart`; `validateBuild` wraps it |
| `builds/builder.ts` | Deterministic beam builder that turns confirmed intent into a parts list |
| `ai/provider.ts`, `ai/prompts/v1.ts`, `v2.ts` | OpenAI call (strict `json_schema`, fallback `json_object`), prompt versions, mock provider for dev/CI |
| `ai/eval.ts` | 30-scenario intent-extraction evaluation; writes `docs/ai-evaluation.md` |
| `payments.ts` | Stripe PaymentIntent create/resume, signed webhook (`payment_intent.succeeded` / `payment_intent.payment_failed` / `charge.refunded`) with `webhook_events` dedupe, 10 s timeout + 1 retry, reconcile, full/partial refunds (`refundStripeAmount` with idempotency key), cancel, mock provider; production fails closed |
| `order-events.ts` | `recordOrderEvent(db, …)` best-effort dated history writer (customer-visible or internal notes) used inside order transactions |
| `orders-helpers.ts` | Pure helpers: return-workflow transitions, BDT rounding, refundable balance, over-refund check, default return refund (unit-tested) |
| `rate-limit.ts` | `express-rate-limit` buckets keyed by signed-in user: 20 return requests / 10 min (`POST /orders/:id/returns`), 120 team order actions / min (`/admin/returns*`, `/admin/orders/:id*`); `429 RATE_LIMITED` + `RateLimit-*` / `Retry-After` headers |
| `invoice.ts` | A4 PDF invoice with `pdf-lib` (amounts labelled `BDT`) |
| `seed/*` | Catalog seed, merch seed, team seed, cleanup scripts — passwords read from `DEMO_*_PASSWORD` env; `seed` and `seed:team` call `assertDemoSeedAllowed()` (`guard.ts`) and refuse unless `ALLOW_DEMO_SEED=true` |

All responses use `{ "ok": true, "data": … }` or
`{ "ok": false, "error": { "code", "message" } }` and carry `x-request-id`.
`errorHandler` maps Zod failures to 400 `VALIDATION_ERROR`, keeps intentional
4xx `apiError` messages (with `requestId`), and for any other error logs
`[requestId] request failed` plus the full error server-side (never
interpolating the user-controlled method/path into the log format string) while
returning a generic 500 `INTERNAL_ERROR` with `requestId`. Raw database, Stripe or provider
messages never reach clients (webhook signature errors, payment-start and
refund failures are logged with the request id and returned as generic text).

### 2.3 Database (`supabase/migrations`)

Hosted Supabase Postgres. Row Level Security is enabled with no public policies
— only the API reaches the database.

| Migration | Adds / changes |
|---|---|
| `20261222130000_baseline.sql` | Core schema: `users`, `addresses`, `categories`, `products`, `reviews`, `sellers` (legacy internal group), `cart_items`, `orders`, `sub_orders`, `order_items`, `builds`, `build_items`, `ai_runs`, `banners`, unused messaging tables (`conversations`, `messages`, `message_reads`) |
| `20261222170000_merchandising.sql` | `banners`, `products.deal_ends_at` |
| `20261223120000_single_vendor_roles.sql` | Roles `customer / staff / manager / admin`; legacy `seller` → `staff` |
| `20261223140000_delivery_zones_cod.sql` | Order delivery zone and payment method / COD fields |
| `20261223160000_builder_v2.sql` | `builds.source`, `builds.pinned_product_id`, `ai_runs.user_id` |
| `20261223180000_google_oauth.sql` | Nullable `users.google_id` with unique index |
| `20261230120000_review_integrity.sql` | Unique `(product_id, user_id)` index `reviews_product_user_uidx` — one review per customer per product |
| `20261230190000_build_item_positions.sql` | `build_items.position` (0 = primary, 1..3 = additional RAM kits / storage drives) + index — existing rows default 0 |
| `20261230200000_order_events_refunds_returns.sql` | `order_events` (dated history, visibility), `orders.idempotency_key` + unique `(user_id, idempotency_key)`, `return_requests` (one open per order item), `refunds` ledger, `webhook_events` dedupe — all RLS-enabled |

**Pooler constraint.** The API connects through Supabase's transaction pooler
with `max: 1` and a serialized query queue (`serializeSql()`). Keep this
invariant unless connection handling is redesigned and load-tested.

**Legacy notes.** `sellers` rows and `seller_id` columns remain as hidden
internal inventory groups; retiring them is on the roadmap. Private builds are
visible by slug to their owner and hidden from guests; public builds are
indexable.

## 3. Core flows

### 3.1 Authentication and roles

- **Password:** `POST /auth/register` / `POST /auth/login` → bcrypt verify →
  signed JWT in an httpOnly, `SameSite=Lax` cookie (7-day `maxAge`, `secure` in
  production).
- **Google OAuth:** `/auth/google/start` sets a signed state JWT (10 min) and
  an httpOnly nonce cookie on the web origin → Google consent (`openid email
  profile`) → `/auth/google/callback` validates state + nonce, exchanges the
  code server-side, fetches userinfo, requires `email_verified`, links by
  `google_id` then lower(email), and creates new users as `customer` with no
  local password. Conflicts, unverified emails and deactivated accounts return
  `/login?error=google_*`. Running OAuth through the web origin keeps the
  session cookie first-party.
- **Authorization:** every authenticated request reloads `role` and `is_active`
  from the database, so role changes and deactivation take effect immediately.
  Admin-only team management guards against self-demotion and removing the last
  active admin. Staff see only `/admin/orders`; managers add dashboard,
  products, offers, banners and orders; admins add `/admin/users`.

### 3.2 Catalog and filtering

- `GET /products` supports search (`q`), category, comma-separated `brand`,
  `spec.<key>=v1,v2`, price range, rating, in-stock, deals, sort and offset
  pagination. Every sort ends with a `p.id` tie-breaker so pagination and the
  sitemap are deterministic.
- `GET /catalog/facets` recomputes filter options for the current query:
  brands scoped to the active department, category-specific spec buckets from
  `categories.spec_schema`, price buckets, rating and availability. Counts are
  disjunctive — each group is computed with every other filter applied — so
  users can see what adding another option would return.
- The catalog UI keeps all state in the URL (shareable, back/forward safe),
  with a sticky desktop sidebar and a mobile slide-over drawer.
- `GET /products/sitemap` returns `{ slug, updated_at }` for all active,
  approved products in one call (registered before `/products/:slug`).
- **Reviews** (`POST /products/:id/reviews`) are verified-purchase only: the
  caller must own a `delivered`, non-refunded order item for the product
  (`order_item_id` is recorded on the review), and the unique
  `(product_id, user_id)` index plus API checks allow one review per customer
  per product (403 `PURCHASE_REQUIRED`, 409 `REVIEW_EXISTS`). Rating aggregates
  are recomputed in the same transaction.

### 3.3 Build Advisor (AI) and RigCheck

```text
free text (EN / BN / Banglish)
  → OpenAI prompt v2 → strict JSON schema (+ Zod) → confidence + missing fields
  → user reviews/edits the brief
  → deterministic beam builder over in-stock, approved parts
  → RigCheck C1–C12 (: pass / fail / pending / info)
  → swap suggestions (image, price delta, budget impact, reason)
  → save · share public page · add all to cart (stock re-validated)
```

- **Guardrails:** prompt v2 handles multi-use phrasing, peripherals exclusion,
  budget sanity bounds (৳5,000–৳20,00,000), avoid-brands, form-factor synonyms,
  Bangla currency variants, display targets and injection resistance.
- **Limits & telemetry:** 10 extractions per 10 minutes and 60/day per user,
  25 s provider timeout, latency/token usage stored in `ai_runs`; model and
  prompt version are attributed server-side and raw model names are not shown
  in buyer-facing UI. `LLM_PROVIDER=mock` keeps dev/CI offline.
- **Evaluation (`gpt-6-luna`, 30 scenarios):** budget 100% (28/28), primary use
  100% (29/29), brand P/R/F1 100% (4/4), clarification 100% (2/2), Bangla/
  Banglish 100% (5/5), schema 100% (30/30), latency p50 1,548 ms / p95
  3,110 ms, 2,055 tokens avg — full table in [ai-evaluation.md](ai-evaluation.md).
  A mock eval gate runs in CI. The model never selects products.

### 3.4 Manual PC Builder

- Public to use; sign-in required to save or add to cart. Eight slots
  (processor, motherboard, RAM, storage, GPU, PSU, case, cooler) with
  required/optional rules by use case. **RAM and Storage hold up to 4 parts
  each** (`MAX_MULTI = 4`): primary stays in `parts.ram` / `parts.storage`,
  additional kits/drives in `BuildParts.extraRam` / `extraStorage`; each entry
  is a `build_items` row ordered by `position` (0 = primary, 1..3 = extras).
- `POST /builds/parts` returns a filterable chooser where every candidate is
  annotated server-side by `candidateCompatibility` (compatible-only is the
  default; blocked parts carry a reason and a "Why it fits" spec view). For RAM
  and storage the request adds `mode: "replace" | "add"` + `slotIndex`, so
  "Add another…" is checked against the build with the candidate appended.
- `POST /builds/check` returns the live C1–C12 checklist, missing required
  categories, estimated load watts (`(CPU TDP + GPU TDP) × 1.4`) and PSU target.
  C2 validates **every** RAM kit's type against `motherboard.ram_type`; C9
  counts NVMe drives against `m2_slots` and SATA drives against `sata_ports`;
  totals, item count and stock include extras.
- `POST /builds/manual` re-validates with `checkBuildDetailed` before saving
  (`builds.source = 'manual'`). `items.ram` / `items.storage` accept one UUID or
  an ordered UUID array (max 4); duplicates are allowed (e.g. two identical
  kits). Drafts persist in `localStorage` + `?parts=` and survive sign-in
  (`?next=/pc-builder…`); when extras exist the share query switches to the
  keyed form `processor:<id>,ram:<id>,ram:<id>,…` (legacy positional queries
  still parse). External/portable USB drives are rejected as system storage.
- Saved builds live in `/account/builds`; public builds render at
  `/build/[slug]` with visitor remix; product pages offer **Build around this
  part** (`?pin=`) and the advisor hands off to the manual builder.

### 3.5 Cart, checkout and payments

- **Cart:** server cart (`cart_items`) with stock caps; live header badge;
  delivery-zone toggle (Inside Dhaka ৳80 / Outside Dhaka ৳130); adding a build
  re-validates stock and visibility.
- **Checkout:** saves an address (new or existing), chooses zone and method
  (Cash on Delivery or Pay online). Prices, fees and totals are computed from
  database values.
- **Cash on Delivery:** order created unpaid with provider `cod`, no
  PaymentIntent; marked paid when the fulfilment status reaches `delivered`.
- **Idempotent checkout:** the web sends a per-attempt `Idempotency-Key` header
  (or `idempotencyKey` in the body); `orders (user_id, idempotency_key)` is
  unique. A repeat returns the same order with `replayed: true` (resuming the
  PaymentIntent for unpaid/failed online orders, or `null` payment for COD/paid);
  a concurrent duplicate that hits the unique index is replayed the same way.
- **Online:** Stripe PaymentIntent in BDT. The signed webhook verifies the
  signature, `metadata.order_id`, `payment_ref`, amount and currency, and
  deduplicates by `event.id` (`webhook_events`; failed handling deletes the row
  so Stripe's retry is processed). `payment_intent.succeeded` marks the order
  paid (from `unpaid` **or** `failed`), `payment_intent.payment_failed` sets
  `failed` + records a `payment_failed` event, `charge.refunded` records an
  internal event and marks fully refunded orders `refunded`. Returning from
  Stripe triggers immediate server-side reconcile plus short polling; **Pay now**
  resumes an `unpaid` or `failed` online order (reusing the open PaymentIntent
  when possible). `POST /orders/:id/cancel` cancels an open PaymentIntent,
  issues a full Stripe refund when already paid (aborting if Stripe fails), and
  writes a matching row to the `refunds` ledger. Cancelled orders are never
  marked paid. Production refuses to start payment without an explicit
  `PAYMENT_PROVIDER` (no silent mock fallback).
- **Invoice:** `GET /orders/:id/invoice` streams an A4 PDF (owner or team).

### 3.6 Fulfilment, order history, returns and refunds

- **Fulfilment:** `placed → confirmed → packed → shipped (tracking required) →
  out_for_delivery → delivered`; staff cancellation restores stock and COD is
  auto-marked paid on delivery. Staff work `/admin/orders`; internal
  `sub_orders` rows are the fulfilment records. Managers manage dashboard,
  products (approve/reject, offers), banners and orders; admins also manage team
  accounts on `/admin/users`.
- **Order history:** every meaningful action appends an `order_events` row
  inside the same transaction where practical (placed, fulfilment steps with
  tracking, COD cash collected, payment paid/failed, cancelled, return
  requested/approved/rejected/received/refunded, refunds). Visibility is
  `customer` or `internal` (staff notes, provider `charge.refunded` notices);
  customers only ever receive `customer` events. `GET /orders/:id` returns
  `events`, `returns`, `refunds`, `refund_total` and `refundable_remaining`.
- **Order hydration:** `decorateOrders()` loads any number of orders in a fixed
  set of queries (`sub_orders`, items, optional events, returns, refunds) and
  groups them in memory — `GET /orders` no longer fans out per order, and
  `/admin/fulfilment` loads all shipment items in one query.
- **Returns (RMA):** a customer can request a return on a `delivered` order item
  (`POST /orders/:id/returns`) for a quantity not already returned or in
  progress. One open request (`requested` / `approved` / `received`) per item is
  enforced by both a check (`RETURN_EXISTS`) and a partial unique index. Staff
  process requests at `/admin/returns` (`PATCH /admin/returns/:id`):
  `requested → approved | rejected | cancelled`, `approved → received`, and
  `approved | received → refunded`; the note is stored as `staff_note` and
  echoed in the customer-visible order event.
- **Refunds ledger:** `performRefund()` validates the amount against the
  remaining refundable balance (`total − sum(refunds)`), calls Stripe
  (`refundStripeAmount`, partial or full, with an idempotency key) **before**
  writing the ledger row, then inserts into `refunds`, records a `refund` event,
  and flips `orders.payment_status` to `refunded` only when the ledger covers
  the full total. COD/mock orders record manual refunds (`cod_manual` / `mock`).
  A Stripe rejection returns `502 REFUND_FAILED` with no DB change; if the
  ledger write fails after Stripe succeeded the API returns
  `REFUND_LEDGER_FAILED` so staff check Stripe before retrying. Staff can also
  issue direct refunds (`POST /admin/orders/:id/refunds`, item × quantity or an
  explicit amount) and internal notes (`POST /admin/orders/:id/notes`);
  `GET /admin/orders/:id` returns the buyer, internal events, returns and
  refunds.

## 4. Caching, rendering and serverless cost

Every Vercel function request counts as an invocation (`rigbd-api` has a 100k/
month Hobby allowance). Two cache layers keep public traffic away from the
function:

| Layer | Scope | TTL / behaviour |
|---|---|---|
| Vercel CDN | Public API `GET`s: `categories`, `brands` (300 s); `products`, `catalog/facets`, `products/:slug`, `merchandising/home`, `banners` (60 s); `search/suggest` (30 s); `products/sitemap` (600 s). Header: `Cache-Control: public, max-age=0, s-maxage=…, stale-while-revalidate=…` (Vercel serves from cache with `x-vercel-cache: HIT/STALE`). | `stale-while-revalidate` = 4–5× `s-maxage` |
| Next Data Cache | Server-side public reads via `apiServerCached`: home `merchandising/home` + five product rails (60 s), `categories` + `brands` (300 s); catalog products + facets (60 s), categories (300 s); PDP detail (60 s), category pool (120 s); header categories (300 s), top-strip banners (60 s); sitemap fetches (3,600 s). | One API call per unique URL per window |
| Static / ISR | `/robots.txt`, `/sitemap.xml` (hourly ISR, 1,679 URLs from the lightweight product index), `/icon.svg` | No API calls per request |

**Never cached:** `/auth/session`, `/cart`, `/orders`, `/admin/*`, private
builds, mutations and 4xx/5xx responses. Admin edits become visible within the
relevant TTL (60–300 s).

**Why this exists:** without these layers, one anonymous home render costs 9
API invocations (8 home calls + header banners), a catalog or product render
4–7, and `/sitemap.xml` was dynamic (18 calls on every request). Measured in
production on 25 Dec: the sitemap index is served `HIT` from Vercel's CDN, web
`/sitemap.xml` is `PRERENDER` → `HIT`, and with the local API stopped, warmed
home/catalog/PDP pages still returned 200 from Data Cache.

**Known limits and next steps:** home still has 8 server calls on a cache miss
— collapse them into one cached home payload; admin lists and `loadOrder` still
have N+1 queries; cache invalidation after admin writes is time-based, not
tag-based. Web functions default to `iad1` while the API is pinned to `sin1`.

## 5. Security model

- **Secrets & seeds:** `.env.local` and Vercel env only; `.env.example` has
  placeholders; seed scripts require `DEMO_*_PASSWORD` and `ALLOW_DEMO_SEED=true`
  (no hardcoded passwords, no accidental production overwrite); legacy
  `seller1..4` accounts are inactive with random passwords.
- **Public repository & supply chain:** secret scanning + push protection,
  Dependabot alerts + automated security updates, private vulnerability
  reporting, CodeQL `security-extended` on pushes/PRs/weekly; both branches
  protected — `production` requires `typecheck-build`, blocks force-push and
  deletion, and is enforced for admins. After the repo went public, production
  demo passwords and `JWT_SECRET` / `JWT_REFRESH_SECRET` were rotated
  (23 Dec 2026) and old sessions invalidated.
- **Web hardening (Wave 1, 30 Dec 2026):** per-request nonce CSP + security
  headers (`proxy.ts`, `next.config.ts`); inline theme and JSON-LD scripts carry
  the nonce; `next/image` is limited to the catalog's retailer hosts +
  `*.supabase.co`. 403/404 images fall back to the branded placeholder.
- **API hardening:** `x-request-id` on every response; 5xx bodies are generic
  with a `requestId`; server logs keep the details; `x-powered-by` off; JSON
  body limit 100 kb; the webhook and payment/refund failures never echo provider
  messages.
- **AuthZ:** DB-checked roles on every request; admin-only team APIs; ownership
  checks on orders, addresses and builds.
- **Payments:** signature-verified webhook with amount/currency/order checks;
  fail-closed production provider; real refunds on paid cancellation.
- **AI:** strict schema + Zod; no catalog access for the model; injection
  resistance in prompt v2 and evaluated; per-user limits and timeout.
- **Reviews:** verified-purchase gate (delivered, non-refunded order item) and
  unique `(product_id, user_id)`; moderation is still a roadmap item.
- **Incident (30 Dec 2026):** an unauthorized rewrite of `production` (seven
  force-pushed commits, 26–28 Dec) and a poisoned Dependabot branch carried
  obfuscated build-time code (`init` scripts, modified `postcss.config.mjs`,
  weakened `.gitignore`). The branch was reset to clean `e7a44b2`, the 14
  compromised Vercel deployments were deleted, PR #15 and its branch were
  closed/removed, both projects were redeployed clean, and `production` was
  protected. **Follow-up:** rotate Vercel API env secrets that those builds
  could read (tracked in ROADMAP §3.3).
- **Orders & money integrity:** checkout is idempotent (`Idempotency-Key` +
  unique index); Stripe webhooks are signature-verified, event-id deduplicated
  and reconciled synchronously on return; refunds are validated against the
  ledger balance before any provider call; order timelines record who did what;
  internal staff notes never reach customer responses.
- **Rate limiting:** AI extraction is DB-backed per user (10 / 10 min, 60 / day);
  the Wave 2A customer return and team order/returns/refund/notes endpoints use
  `express-rate-limit` per account (in-memory per serverless instance, 20 return
  requests / 10 min, 120 team actions / min).
- **Known gaps:** no login/register/public-endpoint rate limiting beyond AI
  extraction and the Wave 2A return/refund endpoints (a shared store is still
  needed for strict global limits); no forgot/reset password; no audit log for
  admin/team mutations (order events cover order history only); no alerting or
  error tracking yet; admin order-detail UI, review moderation and account
  center UI not built. See [ROADMAP.md](../ROADMAP.md).

## 6. Reliability and failure modes

| Failure | Current behaviour |
|---|---|
| API down | Public pages and header chrome catch fetch errors and render with empty sections; `/sitemap.xml` falls back to static + department URLs, then refreshes after revalidation. |
| Stripe webhook delayed | Return from Stripe triggers immediate reconcile (`/orders/:id/sync-payment`) and the order page polls briefly; the webhook is the source of truth when it arrives. |
| OpenAI timeout / outage | 25 s timeout → clear error; the guided form and manual builder work without AI; `LLM_PROVIDER=mock` for local/CI. |
| DB pooler limits | Single connection + serialized query queue avoids pipelined statements on Supavisor; throughput is the main scaling limit. |
| Stale cache | Bounded by TTL (60–300 s). After adding a new API endpoint used by `sitemap.ts`, deploy the API first or redeploy web so the static sitemap picks it up. |
| Realtime messaging | Not available on Vercel serverless; tables exist unused. Needs polling/SSE or a long-lived host. |

## 7. Deployment and operations

| Piece | Setup |
|---|---|
| Web | Vercel project `rigbd-web` (root `apps/web`); `API_INTERNAL_URL` points at the API |
| API | Vercel project `rigbd-api` (root `apps/api`, region `sin1`); custom alias `rigbd-api.vercel.app` |
| Database | Hosted Supabase project; schema via `supabase db push --remote`; RLS on |
| Branching | `production` deploys both projects; `main` mirrors it for CI. Releases merge via PR to `production` (required `typecheck-build` check), then `main` is fast-forwarded. **Preview deployments are disabled on both projects** (`previewDeploymentsDisabled: true`), so pushes to `main` or Dependabot branches create no Vercel builds. Both branches are protected; `production` blocks force-push/deletion and enforces admins. |
| CI | GitHub Actions: typecheck → web lint → 63 unit tests (Vitest 5.1.2) → production build, with concurrency cancellation; separate CodeQL workflow (`security-extended`, JS/TS) on push/PR/schedule |
| Release check | Local `pnpm typecheck && pnpm lint && pnpm test && pnpm build`; PR to `production` (required `typecheck-build` CI + CodeQL), merge, fast-forward `main` with `git push origin production:main`; wait for Vercel Ready; run production smoke (headers/CSP, SEO 27/27, security 15/15, cache 19/19) |
| Observability | Vercel logs; Hobby observability is limited to the last 30 minutes for function metrics and the 30-day usage API is Pro-only |

## 8. Key decisions

| Decision | Choice | Rationale / trade-off |
|---|---|---|
| Business model | Single vendor, internal roles `staff / manager / admin` | Matches StarTech-style retail model; legacy `sellers` tables kept only as internal inventory groups |
| Compatibility | Deterministic RigCheck (C1–C12) shared by both builders | Same guarantees for AI and manual paths; AI cannot select parts |
| AI runtime | OpenAI `gpt-6-luna`, strict `json_schema` + Zod, mock fallback | Predictable JSON; provider quirks (`max_completion_tokens`, no fixed temperature for modern models) handled in one place |
| Payments | Stripe PaymentIntents + signed webhook + COD, fail-closed provider | Server-authoritative totals and stock; real refunds; COD is required for the local market |
| Persistence | Raw SQL with postgres.js + serialized queue (`max: 1`) | Works reliably through Supavisor's transaction pooler; lower throughput than a pool, acceptable for current load |
| Realtime | Not built; DB tables reserved | Vercel serverless cannot hold Socket.IO; needs polling/SSE or a separate host |
| SEO | Static robots, prerendered hourly ISR sitemap backed by one lightweight index | Full product coverage without per-request API cost |
| Caching | Next Data Cache + Vercel CDN `s-maxage`/SWR for public GETs only | Cuts serverless invocations on bot/visitor traffic; bounded staleness ≤ 5 min for admin edits |
| Vercel usage | Production-branch deploys only; previews disabled | Prior setup created ~30 preview builds per project in 14 days; only `production` should deploy |
| Supply chain | Vitest 5.1.2, Dependabot grouped minor/patch, secret scanning + push protection, CodeQL, protected `production` | Zero open Dependabot alerts; changes verified by CI + CodeQL; force-push rewriting blocked |
| Web security | Per-request nonce CSP in `proxy.ts` + static headers in `next.config.ts`; strict image host allowlist | Lets pages stay dynamically rendered while keeping caching in Data Cache/CDN; inline scripts carry the nonce; Stripe Payment Element verified under the policy |

## 9. Related documents

- [PROJECT_BLUEPRINT.md](PROJECT_BLUEPRINT.md) — product scope, requirements, GED 1005 rubric mapping, scorecard
- [ROADMAP.md](../ROADMAP.md) — remaining work, priorities, definition of done
- [PROMPTS.md](PROMPTS.md) — prompt log, expert-refine workflow, enhanced prompt library
- [ai-evaluation.md](ai-evaluation.md) — 30-scenario model evaluation
- [DEMO_SCRIPT.md](DEMO_SCRIPT.md) · [DATA_SOURCES.md](DATA_SOURCES.md)
- [README.md](../README.md) — setup, API overview, demo accounts, deployment
