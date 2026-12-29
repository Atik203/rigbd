<div align="center">
  <img src="docs/assets/banner.jpg" alt="RigBd — Build it right the first time. Single-vendor tech shop & custom PC builder." width="100%" />
</div>

<div align="center">

[![Live Demo](https://img.shields.io/badge/Live_Demo-rigbd--web.vercel.app-E0A43A?style=flat-square&logo=vercel&logoColor=white)](https://rigbd-web.vercel.app/)
[![CI](https://github.com/Atik203/rigbd/actions/workflows/ci.yml/badge.svg?branch=production)](https://github.com/Atik203/rigbd/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Atik203/rigbd/actions/workflows/codeql.yml/badge.svg?branch=production)](https://github.com/Atik203/rigbd/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-3DA639?style=flat-square&logo=opensourceinitiative&logoColor=white)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

</div>

<h1 align="center">RigBd — Tech Shop & Custom PC Builder</h1>

<p align="center">
  A production-minded, <b>single-vendor</b> tech store and custom PC builder.<br/>
  Describe your PC in English, Bangla or Banglish with the <b>AI Build Advisor</b>, or pick every part yourself in the <b>PC Builder</b> — a deterministic <b>RigCheck</b> engine validates compatibility, stock and budget before anything reaches the cart.
</p>

<p align="center">
  <a href="https://rigbd-web.vercel.app/"><b>Live storefront</b></a> ·
  <a href="https://rigbd-api.vercel.app/api/v1/health"><b>API health</b></a> ·
  <a href="docs/ARCHITECTURE.md"><b>Architecture</b></a> ·
  <a href="ROADMAP.md"><b>Roadmap</b></a> ·
  <a href="docs/PROJECT_BLUEPRINT.md"><b>Blueprint</b></a> ·
  <a href="docs/ai-evaluation.md"><b>AI evaluation</b></a>
</p>

> Built for **GED 1005 — AI Literacy and Prompt Engineering** (UIU) and extended as a portfolio project. AI is deliberately scoped to structured intent extraction; compatibility, pricing, stock and checkout are deterministic code covered by 63 unit tests.

## Highlights

- **Two ways to build a PC, one compatibility engine.** The AI Build Advisor turns a free-text request into a verified build; the Manual PC Builder offers a server-annotated, compatible-only chooser across eight slots, with up to four RAM kits and four storage drives. Both share live **RigCheck (C1–C12)**, wattage/PSU targets, save/share/remix and add-all-to-cart.
- **Commerce that handles the real flow.** Inside Dhaka ৳80 / Outside Dhaka ৳130 delivery, Cash on Delivery or Stripe card, idempotent checkout, failed-payment retry, signed webhooks with event dedupe, staff fulfilment, returns/RMA, partial/full refunds with a ledger, and PDF invoices.
- **Catalog built for spec shopping.** 1,655 SKUs across 20 departments, department-aware facets with live disjunctive counts (socket, RAM type, refresh rate, form factor and more), spec-sheet product pages and Spec Bench 3D visualisations.
- **Single-vendor roles.** `customer`, `staff`, `manager` and `admin`; sessions are re-checked against the database on every request. The console covers orders, returns & refunds, banners, offers, product moderation and team management.
- **Hardened and public-repo ready.** Nonce CSP and security headers, verified-purchase reviews, `Idempotency-Key` checkout, rate-limited returns/refunds endpoints, request IDs with sanitized API errors, secret scanning + push protection, CodeQL and protected branches.
- **Measured, not assumed.** A 30-scenario AI eval (100% schema-valid, 100% budget and primary-use accuracy, p50 1,548 ms), 63 unit tests, Playwright browser flows and production smoke checks after every release.
- **Designed to feel like a product.** A "solder-mask & silkscreen" design system, interactive 3D hero, dark mode without flash, keyboard and reduced-motion support, plus SEO with `sitemap.xml` (1,679 URLs), JSON-LD and rich metadata.

## Screenshots

<div align="center">
  <img src="docs/screenshots/home.jpg" alt="RigBd storefront home page" width="100%" />
</div>

| Catalog v3 — department-aware facets | Manual PC Builder — live RigCheck |
|---|---|
| ![Catalog page showing RAM memory-type and capacity facets with live counts](docs/screenshots/catalog.jpg) | ![PC Builder with parts selected, RigCheck passed, wattage and PSU target](docs/screenshots/pc-builder.jpg) |
| **Product detail** | **Build Advisor v2** |
| ![Product detail page with gallery and key specs](docs/screenshots/product.jpg) | ![Build Advisor intent form with confidence and editable fields](docs/screenshots/build-advisor.jpg) |
| **Admin console** | **Shared public build** |
| ![RigBd admin dashboard](docs/screenshots/admin.jpg) | ![Shared public build page with build sheet and RigCheck report](docs/screenshots/build-share.jpg) |

<sub>Captured from the live deployment at 1280×800.</sub>

## Architecture

```mermaid
flowchart LR
  UI["Next.js 16 · React 19 · Tailwind 4"] --> WEB["Vercel rigbd-web<br/>SSR + /api/* rewrite"]
  WEB --> API["Vercel rigbd-api<br/>Express 4 serverless · sin1"]
  API --> DB[("Supabase Postgres<br/>RLS on, no public policies")]
  API --> AI["OpenAI<br/>intent extraction only"]
  API -- "create · reconcile · refund" --> STRIPE["Stripe<br/>PaymentIntents · refunds"]
  STRIPE -- "signed webhook" --> API
```

For components, request flows, caching TTLs, security and failure modes, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

- **API is the only data door.** Postgres is reached only through the Express API; inputs are validated with Zod and responses use a `{ ok, data | error }` envelope. The API's postgres.js client uses `max: 1` + `serializeSql()` for Supavisor.
- **Money and stock are server-authoritative.** Checkout snapshots prices, computes delivery fees and totals on the server, and decrements stock atomically — client totals are never trusted.
- **Payments are verified, not assumed.** Stripe webhooks are signature-verified, amount/currency checked and event-id deduplicated; payments reconcile on return and by polling; production fails closed; refunds are validated against the ledger before any provider call.
- **AI has a narrow, typed contract.** The model returns intent only (budget, primary use, brand preferences, targets, notes) validated against strict JSON schema + Zod. It never picks parts, prices or compatibility; prompt v2 is versioned and a mock provider runs offline/CI.
- **Compatibility is server-authoritative.** The chooser annotates every candidate via `candidateCompatibility`, and saving or adding a build re-runs the full RigCheck.

## Tech stack

| Layer | Stack |
|---|---|
| Web | Next.js 16 (App Router), React 19, TypeScript strict, Tailwind CSS 4, three.js |
| API & data | Express 4 serverless, Zod 4, postgres.js, Supabase Postgres with SQL migrations |
| AI | OpenAI `gpt-6-luna` for intent extraction; mock provider for offline dev/CI |
| Payments | Stripe PaymentIntents, signed webhooks, refunds (test mode) + Cash on Delivery; `pdf-lib` invoices |
| Auth | Email + password (bcrypt, httpOnly JWT cookie) and Google OAuth 2.0 Authorization Code flow |
| Tooling | pnpm 12, Node 24, Vitest, Playwright, GitHub Actions, Vercel |

## Repository layout

```text
rigbd/
├─ apps/web/                 Next.js 16 storefront + admin console
├─ apps/api/                 Express API: routes, RigCheck/builder, payments, AI, invoices, seeds
├─ packages/shared/          Shared Zod schemas + types (@rigbd/shared)
├─ supabase/migrations/      Versioned SQL migrations (9 applied)
├─ research/                 Catalog provenance notes + published seed catalog
├─ scripts/research/         Python research collectors (not app runtime)
├─ docs/                     Architecture, blueprint, prompt log, evaluations, screenshots
└─ .github/                  CI, CodeQL, Dependabot, issue/PR templates
```

## Getting started

**Prerequisites:** Node.js 24+, pnpm 12+ (`corepack enable`), and a hosted Supabase project linked with the Supabase CLI (no Docker needed). OpenAI and Stripe keys are optional locally — `LLM_PROVIDER=mock` and `PAYMENT_PROVIDER=mock` work offline.

```bash
git clone https://github.com/Atik203/rigbd.git
cd rigbd
pnpm install
cp .env.example .env.local       # fill in database, JWT and optional AI/Stripe/Google keys

supabase link --project-ref <project-ref>
supabase db push --remote --password "$DB_PASSWORD" --yes

ALLOW_DEMO_SEED=true pnpm seed    # 1,655-SKU catalog, offers/banners and demo accounts (explicit opt-in)
pnpm dev:api                      # http://localhost:4000/api/v1/health
pnpm dev:web                      # http://localhost:3000
```

**Configuration.** [`.env.example`](.env.example) documents every variable: database (`DATABASE_URL`, Supabase keys), web ↔ API (`API_INTERNAL_URL`, `WEB_ORIGIN`, `PORT`), auth (`JWT_SECRET`, `JWT_REFRESH_SECRET`, optional `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` with redirect URI `{WEB_ORIGIN}/api/v1/auth/google/callback`), AI (`OPENAI_API_KEY`, `OPENAI_MODEL`, `LLM_PROVIDER`), payments (`PAYMENT_PROVIDER`, Stripe keys and webhook secret) and demo seeding (`DEMO_*`, `ALLOW_DEMO_SEED`). Never commit `.env.local` or real keys — see [`SECURITY.md`](SECURITY.md).

## Demo accounts & roles

`pnpm seed` and `pnpm seed:team` create these accounts from `DEMO_*` env values and refuse to run unless `ALLOW_DEMO_SEED=true` is set for that command (`$env:ALLOW_DEMO_SEED='true'; pnpm seed` on PowerShell). No live passwords are stored in this repository.

| Role | Email | Access |
|---|---|---|
| Customer | `customer@rigbd.demo` | Storefront, Build Advisor, own builds, cart/checkout, orders and returns |
| Staff | `staff@rigbd.demo` | `/admin/orders` fulfilment queue and `/admin/returns` returns & refunds |
| Manager | `manager@rigbd.demo` | Staff access + `/admin` dashboard, products, offers and banners |
| Admin | `admin@rigbd.demo` | Everything + Team & roles (`/admin/users`) |

`requireAuth` reloads role and active status from the database on every request, so demotion or deactivation is immediate. Admins cannot demote themselves or remove the last admin. RigBd has no external sellers; legacy `/seller/*` routes redirect to the single-vendor surfaces.

## API overview

Endpoints live under `/api/v1` and return `{ "ok": true, "data": ... }` or `{ "ok": false, "error": { "code", "message" } }`. Auth uses an httpOnly cookie re-checked against the database on every request.

| Area | Representative endpoints | Access |
|---|---|---|
| Auth & profile | `POST /auth/register`, `POST /auth/login`, `GET /auth/google/start`, `PATCH /users/me`, addresses | Public / signed-in |
| Catalog | `GET /products`, `GET /products/:slug`, `GET /catalog/facets`, `GET /search/suggest`, `POST /products/:id/reviews` | Public (signed-in to review) |
| Cart & payments | `GET /cart`, `POST /cart/items`, `POST /checkout` (`Idempotency-Key`), `POST /orders/:id/pay`, `POST /payments/webhook/stripe` | Signed-in / Stripe |
| Orders & returns | `GET /orders`, `GET /orders/:id`, `GET /orders/:id/invoice`, `POST /orders/:id/returns` | Owner or team |
| Builds | `POST /builds/extract`, `POST /builds/check`, `POST /builds/parts`, `POST /builds/manual`, `GET /builds/:slug`, `GET /me/builds` | Public / owner |
| Admin | `/admin/users`, `/admin/products`, `/admin/banners`, `/admin/fulfilment`, `/admin/orders`, `/admin/returns`, `/admin/orders/:id/refunds` | Role-scoped (staff → manager → admin) |

Detailed flows and guards: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## AI Build Advisor & RigCheck

The Build Advisor extracts budget, use case, brand preferences and constraints from free text (English, Bangla or Banglish), lets the user confirm/edit them, then a deterministic beam builder selects parts. **RigCheck** evaluates 12 structured rules — socket, memory type, case form factor, GPU clearance, cooler clearance, PSU wattage and form factor, storage interface, required parts, stock and budget — each returning `pass / fail / pending / info` with a fix. Extraction is limited to 10 requests / 10 minutes and 60/day per user, with token/latency telemetry in `ai_runs` and a 25 s provider timeout.

**Evaluation (`gpt-6-luna`, 30 scenarios — [`docs/ai-evaluation.md`](docs/ai-evaluation.md)):** schema-valid 100% (30/30), budget 100% (28/28), primary use 100% (29/29), brand recall 100% (4/4), Bangla/Banglish budget 100% (5/5), clarification 100% (2/2); latency p50 1,548 ms / p95 3,110 ms. The set includes vague requests, an impossible ৳5,000 gaming budget, "1.5 lakh" numerals and an injection attempt; a mock-provider eval gate runs in CI.

## Quality & testing

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build   # CI gate (63 Vitest tests)
pnpm --filter @rigbd/api eval:ai                         # 30-scenario live intent-extraction eval
```

- **Unit (63 tests):** every RigCheck rule (C1–C12, multi-RAM/storage slot counting), builder, catalog facets, Google OAuth helpers, API error/request-id boundary, refund/return workflow helpers and the mock eval gate.
- **Integration & browser:** API flows for COD/zone/Stripe, checkout idempotency, fulfilment, returns/refunds and failed-payment retry (31 Wave 2A checks + 39 core checks), plus Playwright browser journeys at 1280 px and 375 px. These suites run locally and after releases; they are not yet committed to CI.
- **CI/CD & release checks:** `typecheck-build` (typecheck, lint, tests, production build) runs on every push and PR; CodeQL (`security-extended`) runs on push, PR and weekly. Both `production` and `main` are protected. A 32-check production smoke suite and 15 Wave 2A checks run against the live deployment after each release.

## Deployment

| Piece | Setup |
|---|---|
| Web | Vercel `rigbd-web` (root `apps/web`), rewrites `/api/*` to the API |
| API | Vercel `rigbd-api` (root `apps/api`, region `sin1`) |
| Data | Hosted Supabase Postgres; `supabase db push --remote` |
| Payments / AI | Stripe PaymentIntents + signed webhook at `/api/v1/payments/webhook/stripe`; OpenAI `gpt-6-luna` |

- **Release flow:** branch → PR to protected `production` (required `typecheck-build`, no force-push, enforced for admins) → squash merge → `main` mirrors `production`. Only `production` deploys; preview deployments are disabled on both projects.
- **Security & caching:** per-request nonce CSP and security headers in `apps/web/proxy.ts`; public SSR reads use Next's Data Cache (60–300 s) and public API GETs send CDN cache headers; `/sitemap.xml` is hourly ISR; user-specific reads are `no-store`.

## Roadmap

**Overall blueprint completion: ~86%** — full scorecard, prioritized backlog and definition of done in [`ROADMAP.md`](ROADMAP.md).

| Horizon | Focus |
|---|---|
| Shipped | Single-vendor roles + team console, Google OAuth, storefront redesign + 3D hero + Spec Bench, catalog v3 facets, AI Build Advisor, Manual PC Builder (multi-RAM/storage), RigCheck C1–C12, COD + Stripe checkout v2, order tracking/invoices, **Wave 1 hardening**, **Wave 2A commerce** (idempotent checkout, failed-payment retry, order events, N+1 fix, returns/RMA, refund ledger, webhook failed/refunded + dedupe), SEO, docs |
| Next | **Wave 2B:** remaining auth/public rate limits, password reset/change, audit log + permissions map. **Wave 2C:** admin order-detail UI, product workspace + uploads, review moderation, account center, CI integration + Playwright. Submission pack: demo video, slides, portfolio evidence. |
| Later | Support inbox, price history/alerts, compare tray, wishlist, community builds, analytics, observability, scale hardening |

## Documentation

| Document | What it covers |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | As-built system: components, flows, caching, security, failure modes |
| [`docs/PROJECT_BLUEPRINT.md`](docs/PROJECT_BLUEPRINT.md) | Scope, requirements, GED 1005 rubric mapping, scorecard, risks |
| [`ROADMAP.md`](ROADMAP.md) | Completion scorecard, prioritized backlog, sprint plan, definition of done |
| [`docs/PROMPTS.md`](docs/PROMPTS.md) | Prompt log, expert-refine workflow, prompt library |
| [`docs/ai-evaluation.md`](docs/ai-evaluation.md) | 30-scenario intent-extraction evaluation |
| [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) | 3-minute demo script and Q&A notes |
| [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md) | Catalog provenance, verification rules and licensing |
| [`CHANGELOG.md`](CHANGELOG.md) · [`AGENTS.md`](AGENTS.md) | Release history; operating guide for AI agents and contributors |

## Data, licensing & credits

- **Catalog:** 1,660 entries imported from public product listings, 5 parse-artifact SKUs deactivated and 1 price repaired, leaving **1,655 active SKUs** — see [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md) and [`research/SEED_CATALOG_V3.md`](research/SEED_CATALOG_V3.md).
- **Images & trademarks:** development uses reference image URLs; replace them with licensed or permitted images (Supabase Storage `product-images`) before public launch. Product names and brands belong to their owners; RigBd is an independent academic/portfolio project.
- **Course context:** built for GED 1005 (AI Literacy and Prompt Engineering) at United International University; AI is used only for intent extraction and every prompt is logged in [`docs/PROMPTS.md`](docs/PROMPTS.md).

## Contributing & security

Contributions and bug reports are welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md) for setup, branch/commit conventions and pre-PR checks, and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) for community expectations. Report security issues privately via [`SECURITY.md`](SECURITY.md); never paste secrets into issues or PRs.

## License

Released under the [MIT License](LICENSE). © 2026 Atikur Rahaman.
