<div align="center">
  <img src="docs/assets/banner.jpg" alt="RigBd — Build it right the first time. Single-vendor tech shop & custom PC builder." width="100%" />
</div>

<div align="center">

[![Live Demo](https://img.shields.io/badge/Live_Demo-rigbd--web.vercel.app-E0A43A?style=flat-square&logo=vercel&logoColor=white)](https://rigbd-web.vercel.app/)
[![CI](https://github.com/Atik203/rigbd/actions/workflows/ci.yml/badge.svg?branch=production)](https://github.com/Atik203/rigbd/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-3DA639?style=flat-square&logo=opensourceinitiative&logoColor=white)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-0C3B2C?style=flat-square)](CONTRIBUTING.md)
[![GitHub stars](https://img.shields.io/github/stars/Atik203/rigbd?style=flat-square&logo=github)](https://github.com/Atik203/rigbd/stargazers)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-087EA4?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Stripe](https://img.shields.io/badge/Stripe-Payments-635BFF?style=flat-square&logo=stripe&logoColor=white)](https://stripe.com/)
[![OpenAI](https://img.shields.io/badge/AI-OpenAI-412991?style=flat-square&logo=openai&logoColor=white)](https://openai.com/)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://vercel.com/)
[![pnpm](https://img.shields.io/badge/pnpm-12-F69220?style=flat-square&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![Node](https://img.shields.io/badge/Node-24-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)

</div>

<h1 align="center">RigBd — Tech Shop & Custom PC Builder</h1>

<p align="center">
  A production-minded, <b>single-vendor</b> tech store and custom PC builder.<br/>
  Describe a PC in English, Bangla or Banglish — the <b>AI Build Advisor</b> extracts your intent — or pick every part yourself in the <b>PC Builder</b>. A deterministic <b>RigCheck</b> engine verifies compatibility, stock and budget before anything reaches your cart.
</p>

<p align="center">
  <a href="https://rigbd-web.vercel.app/"><b>Live storefront</b></a> ·
  <a href="https://rigbd-api.vercel.app/api/v1/health"><b>API health</b></a> ·
  <a href="ROADMAP.md"><b>Roadmap</b></a> ·
  <a href="docs/PROJECT_BLUEPRINT.md"><b>Blueprint</b></a> ·
  <a href="docs/ai-evaluation.md"><b>AI evaluation</b></a>
</p>

> Built for **GED 1005 — AI Literacy and Prompt Engineering** (UIU) and extended as a portfolio project. The AI is deliberately scoped to one job — structured intent extraction. Compatibility, pricing, stock and checkout are deterministic code covered by 46 unit tests.

## Contents

- [Highlights](#highlights)
- [Screenshots](#screenshots)
- [Feature tour](#feature-tour)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Demo accounts](#demo-accounts)
- [API overview](#api-overview)
- [AI Build Advisor & RigCheck](#ai-build-advisor--rigcheck)
- [Delivery, payments & orders](#delivery-payments--orders)
- [Roles & access](#roles--access)
- [Quality & testing](#quality--testing)
- [Deployment](#deployment)
- [Roadmap](#roadmap)
- [Documentation](#documentation)
- [Data, licensing & credits](#data-licensing--credits)
- [Contributing & security](#contributing--security)
- [License](#license)

## Highlights

- **Two ways to build a PC, one compatibility engine.** Pick parts manually in the **PC Builder** (`/pc-builder`) with a server-annotated part chooser, live C1–C12 RigCheck and wall-to-wall wattage/PSU feedback — or describe the PC in plain language and let the **AI Build Advisor** extract your intent (prompt v2, strict JSON-schema outputs, per-user rate limits). Both paths share the same build sheet, RigCheck rules, share pages and add-to-cart.
- **AI where it helps, deterministic where it matters.** OpenAI extracts only budget, use case, brand preferences and constraints from free text; the builder, compatibility rules, prices and stock all come from code. The 30-scenario eval covers English, Bangla, Banglish, vague prompts, impossible budgets, multi-use requests and prompt injection.
- **1,655 active SKUs across 20 departments** — components, laptops, monitors, gaming gear, audio and wearables, with real spec sheets that drive compatibility checks, chooser facets, filters and product-page visualisations.
- **Category-aware faceted catalog.** Every department gets its own filter set with live counts: RAM filters by memory type, capacity, speed and modules (and lists only RAM brands); processors by socket, cores and TDP; monitors by screen size, resolution and refresh rate; plus multi-select brands, price buckets/custom range, rating and availability. Counts are disjunctive, options adapt to the current filters, and the same panel works as a sticky desktop sidebar or a slide-over mobile drawer.
- **RigCheck — 12-rule compatibility engine.** CPU socket, memory type, case form factor, GPU clearance, cooler socket + clearance, PSU wattage + form factor, storage interface, required parts, stock and budget — every rule is a structured `pass / fail / pending / info` check with a fix message.
- **Bangladesh-ready commerce.** Inside Dhaka ৳80 / Outside Dhaka ৳130 delivery, **Cash on Delivery** or card via **Stripe**, checkout v2, order tracking v2, downloadable **PDF invoices**, a staff fulfilment queue and a **Pay now** retry flow for pending online orders.
- **Single-vendor role model.** `customer`, `staff`, `manager` and `admin` — sessions are re-checked against the database on every request, and admins manage the team from `/admin/users`.
- **A storefront with a point of view.** The "solder-mask & silkscreen" design system, an interactive 3D exploded mainboard hero, Spec Bench visualisations for GPUs and monitors, a dark mode without flash, and keyboard/reduced-motion accessibility.
- **Discoverable and public-repo ready.** `robots.txt` + `sitemap.xml` (all 1,655 products + 20 departments), canonical/OG/Twitter metadata, JSON-LD (Organization, WebSite, Product, BreadcrumbList) and `noindex` on private pages; **Google OAuth** on login and register; rotated demo credentials, env-only seed scripts and GitHub secret scanning + push protection.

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

<sub>Screenshots captured from the live deployment at 1280×800. The shared build above is live at [`/build/falcon-rtx-gaming-build-127ba2`](https://rigbd-web.vercel.app/build/falcon-rtx-gaming-build-127ba2).</sub>

## Feature tour

**Storefront & catalog**
- Category mega-menu header, scoped search with keyboard-navigable suggestions, account menu, live cart badge, admin-managed top strip, mobile drawer and search overlay.
- Home page with admin-managed hero carousel, 20-department grid, offers rail, Build Advisor band, product tabs, spotlights, promo cards, brand grid and FAQ.
- **Catalog v3** — department mastheads, sibling rail and quick-filter toggles, sort, active-filter chips and pagination. The sticky sidebar (slide-over drawer on mobile) shows a department switcher, in-results search, searchable multi-select **Brand** list scoped to the department, **category-specific spec facets** with live option counts (socket, cores, TDP, memory type, capacity, speed, VRAM, length, wattage, efficiency, supported sockets, screen size, resolution, refresh rate…), price buckets + custom range, rating and availability/offer toggles. Spec filters use clean `spec.<key>=value` URL params and combine with every existing catalog link.
- Public build pages and product pages link straight into the builder; toasts (Sonner) confirm adds, saves, shares and errors in a theme-matched style.

**Product pages**
- Zoomable gallery, offer pricing with countdown, key-spec tiles, quantity stepper and add-to-cart.
- **Spec Bench** for GPUs and monitors — scroll-synced 3D schematics built from real specs, plus fit, PSU and PPI meters.
- Grouped spec sheet (collapsible, copy, print), review summary with filterable star reviews, compare table, related products and recently viewed.

**Manual PC Builder (`/pc-builder`)**
- Use it signed out; sign in only to save or add to cart — drafts survive login (localStorage + `?parts=` URL + `next` redirect).
- Eight component slots (Processor, Motherboard, RAM, Storage, Graphics Card, Power Supply, Case, CPU Cooler) with required/optional rules per use case. **Memory and Storage accept up to 4 entries each** — use **Add another memory kit** / **Add another storage drive** and RigCheck checks every kit's memory type and counts M.2 slots / SATA ports for all drives.
- Filterable **part chooser** per slot: category-specific facets generated from real specs (socket, cores, TDP, RAM type, form factor, VRAM, length, wattage, efficiency, supported sockets…), search, brand, sort, pagination, **Compatible only** (on by default) and in-stock toggles.
- Server-annotated compatibility: every candidate is checked by RigCheck against your current selection; incompatible parts are marked and cannot be added, with a one-line reason and a "Why it fits" spec expander.
- Live **RigCheck panel** (C1–C12 with pass/fail/pending/info + fixes), estimated load watts `(CPU + GPU TDP) × 1.4`, PSU target, optional budget tracking, save, public share link, and **Add all to cart** once every required part is present, in stock and compatible.
- Entry points: header, product pages (**Build around this part** pins a component into its slot), shared build pages (**Remix in PC Builder**) and the Build Advisor (**Open in manual builder**).

**Build Advisor (`/build-advisor`)**
- Free-text request in English, Bangla or Banglish → strict-JSON intent extraction (prompt v2, `json_schema` structured outputs with `json_object` fallback) → editable confirmation step → deterministic beam builder → RigCheck report → compatible swap suggestions with images and budget impact → add the whole build to the cart → shareable public build page.
- Guardrails: 10 extractions per 10 minutes and 60/day per user, 25 s provider timeout, token-usage and latency telemetry stored in `ai_runs`, model/prompt attribution decided server-side (never from the client) and no model names shown in buyer-facing UI.
- 30-scenario evaluation against the production model (`gpt-6-luna`) — budget 100% (28/28), primary use 100% (29/29), brand recall 100% (4/4), clarification 100% (2/2), Bangla/Banglish budget 100% (5/5), schema validity 100% (30/30), latency p50 1,548 ms / p95 3,110 ms — in [`docs/ai-evaluation.md`](docs/ai-evaluation.md).
- Saved builds, visibility and remixing live in **My builds** (`/account/builds`): rename, make public/private, copy link, duplicate, delete, add to cart, remix in the builder. Public build pages (`/build/[slug]`) show the build sheet, budget bar, wattage, RigCheck report and a **Remix & add all to cart** flow for visitors.

**Cart, checkout & payments**
- Server-side cart with stock caps, Inside/Outside Dhaka zone toggle, single RigBd order with internal fulfilment records.
- **Checkout v2**: accessible `<form>`, saved or new address with labelled fields and district select, delivery-area radios, **Cash on Delivery** or **Pay online**, sticky order summary. Checkout sends an `Idempotency-Key`, so a double-click or network retry replays the same order instead of creating a duplicate.
- Stripe PaymentIntent + signed webhook with immediate reconcile and short polling; failed payment attempts show a clear **Payment failed → Pay now** retry state; webhook also handles `payment_intent.payment_failed` and `charge.refunded` with event-id dedupe and explicit Stripe timeouts; open PaymentIntent cancelled on cancel; real full/partial Stripe refunds; production payment mode fails closed.

**Orders & fulfilment**
- **Orders v2** with filter tabs, thumbnails, COD/payment badges and invoice links.
- **Order detail v2**: step timeline, **dated order history** (placed, payment, fulfilment with tracking, returns and refunds, internal staff notes hidden from customers), courier/tracking card, COD collect-on-delivery details, cancel confirmation, Buy again, **Pay now** retry panel and **PDF invoice** download.
- **Returns & refunds**: delivered items can be returned from the order page (quantity + reason). Staff process requests at `/admin/returns` — approve, reject, mark received, then refund with an editable amount; direct partial refunds and internal notes are available through the admin order APIs. Every refund is recorded in a refund ledger (`refunds`), Stripe refunds go back through Stripe, COD refunds are recorded as manual refunds, and the order is marked fully refunded only when the ledger reaches the order total.
- Staff queue at `/admin/orders`: valid transitions (`placed → confirmed → packed → shipped → out_for_delivery → delivered`), tracking required to ship, restock on cancel, COD auto-marked paid on delivery; orders hydrate in a fixed number of queries (no per-order N+1).

**Admin & team console**
- Role-filtered console at `/admin`: dashboard stats, offers, banners, product moderation, orders and **returns & refunds** (`/admin/returns`).
- **Team & roles** (`/admin/users`, admin only): create staff/manager/admin accounts, change roles, reset passwords, deactivate accounts, with guards against self-demotion and removing the last admin.
- Accounts: register/login with bcrypt + httpOnly JWT cookie, **Continue with Google** (OAuth 2.0 Authorization Code flow on both login and register), profile and address management. Google-created accounts have no local password and are created as `customer`; existing accounts with the same verified Google email are linked automatically.

**Design system**
- "Solder-mask & silkscreen" v2 theme: cool silkscreen canvas, deep board-green bands, copper actions, Rajdhani numerals, PCB motifs, persistent light/dark toggle, reduced-motion support.

**SEO & discoverability**
- `app/robots.ts` serves `/robots.txt` (allows the storefront, blocks `/admin`, `/api/`, `/account/`, `/cart`, `/checkout`, `/orders`, `/login`, `/register`, `/seller/`) and `app/sitemap.ts` serves `/sitemap.xml` — **1,679 URLs**: home, catalog, PC Builder, Build Advisor, 20 departments and all 1,655 products. The route is prerendered as static **hourly ISR** and reads products from one lightweight `GET /api/v1/products/sitemap` index instead of paging the catalog, with a graceful fallback if the API is unavailable at build time.
- Rich metadata via `metadataBase`, title templates and per-page `generateMetadata`: canonical URLs, keywords, Open Graph + Twitter cards (branded 1200×630 `og-cover.jpg` and 512×512 logo), and category-specific catalog titles/descriptions. Auth and transactional pages (`/login`, `/register`, `/cart`, `/checkout`, `/orders`, `/account/*`, `/admin/*`) are `noindex, nofollow`; private shared builds are excluded from indexing.
- JSON-LD structured data: `Organization` + `WebSite` (with SearchAction) on the home page, `Product` (price, BDT currency, availability, SKU, seller, ratings, images) + `BreadcrumbList` on product pages, and `BreadcrumbList` on catalog and shared build pages.
- Deterministic product ordering (`created_at`, `id` tie-breakers) keeps catalog pagination stable; optional `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` adds the Search Console meta tag; `NEXT_PUBLIC_SITE_URL` overrides the canonical origin (defaults to the production web URL).

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js 16 App Router<br/>React 19 · Tailwind CSS 4<br/>3D hero + Spec Bench"]
  end

  subgraph Vercel["Vercel"]
    WEB["rigbd-web<br/>SSR + /api/* rewrite"]
    API["rigbd-api<br/>Express 4 serverless · sin1"]
  end

  subgraph Services["Managed services"]
    DB[("Supabase Postgres<br/>RLS on, no public policies")]
    AI["OpenAI<br/>intent extraction only"]
    STRIPE["Stripe<br/>PaymentIntents · refunds"]
  end

  UI --> WEB
  WEB -- "/api/*" --> API
  API -- "SQL migrations · postgres.js" --> DB
  API -- "strict JSON → Zod" --> AI
  API -- "create / reconcile / refund" --> STRIPE
  STRIPE -- "signed webhook" --> API
```

For the full as-built reference — components, request flows, caching layers and TTLs, security model, failure modes and key decisions — see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

**Engineering decisions worth knowing**

- **The API is the only data door.** Postgres is reached only through the Express API; Supabase clients never query tables directly. Inputs are validated with Zod and responses use a `{ ok, data | error }` envelope.
- **Pooler-safe queries.** `apps/api/src/db.ts` uses a single connection (`max: 1`) plus `serializeSql()` so Supavisor's transaction pooler never receives pipelined statements.
- **Money and stock are server-authoritative.** Checkout snapshots prices, computes delivery fees and totals on the server, and decrements stock atomically in a transaction.
- **Payments are verified, not assumed.** Stripe webhooks are signature-verified and cross-check order reference, amount and currency; `POST /orders/:id/sync-payment` reconciles immediately on return from Stripe; production never silently falls back to the mock provider.
- **AI has a narrow, typed contract.** The model returns intent only (budget, primary use, brand preferences, targets, notes), validated against a strict JSON schema + Zod. It never selects parts, sets prices or decides compatibility. The prompt is versioned (`v2`) and stored on each build; raw model names are hidden from buyer-facing UI.
- **Compatibility is server-authoritative.** The manual builder's chooser annotates every candidate server-side with [`candidateCompatibility`](apps/api/src/builds/rigcheck.ts), and `POST /builds/manual` re-runs the full RigCheck before saving. External/portable USB drives are rejected as system storage.

## Tech stack

| Layer | Choice |
|---|---|
| Web | Next.js 16 (App Router), React 19, TypeScript strict, Tailwind CSS 4 |
| UI system | In-house "solder-mask & silkscreen" tokens, primitives in `apps/web/components/ui`, light/dark themes, Sonner toasts themed with the same tokens |
| Auth | Email + password (bcrypt + httpOnly JWT cookie) and **Google OAuth 2.0** (Authorization Code flow, state JWT + nonce cookie) |
| 3D / interactive | three.js + @react-three/fiber — lazy-mounted on capable desktops, SVG poster fallbacks |
| API | Express 4, TypeScript, Zod 4, postgres.js — Vercel serverless function |
| Database | Supabase Postgres with versioned SQL migrations in `supabase/migrations/` |
| AI | OpenAI `gpt-6-luna` for intent extraction; `LLM_PROVIDER=mock` regex extractor for offline dev/CI |
| Payments | Stripe PaymentIntents, signed webhook, refunds (test mode) + Cash on Delivery |
| Invoicing | `pdf-lib` A4 PDF invoices (amounts labelled BDT) |
| Testing | Vitest unit tests, 30-scenario AI eval, Playwright smoke flows |
| Tooling | pnpm 12 workspaces, Node 24, GitHub Actions CI, Vercel + Supabase hosting |

## Repository layout

```text
rigbd/
├─ apps/
│  ├─ web/                  Next.js 16 App Router storefront + admin console
│  │  ├─ app/               catalog, product, build-advisor, pc-builder, build, cart, checkout, orders, admin, robots.ts, sitemap.ts
│  │  ├─ components/        header, home hero, PDP + Spec Bench, catalog filters, builder, admin shell, UI primitives & toaster
│  │  └─ lib/               API client, catalog filters, builder helpers, formatting, PDP models, SEO/JSON-LD helpers
│  └─ api/                  Express API (Vercel serverless function)
│     ├─ src/routes.ts      REST endpoints (auth, catalog, cart, checkout, orders, builds, admin)
│     ├─ src/builds/        RigCheck rules, deterministic beam builder, unit tests
│     ├─ src/payments.ts    Stripe provider, webhook, reconcile, refunds + mock provider
│     ├─ src/ai/            OpenAI provider, versioned prompts, 30-scenario eval
│     ├─ src/invoice.ts     PDF invoice generator
│     └─ src/seed/          catalog, merchandising and team seeds
├─ packages/shared/         shared Zod schemas + types (@rigbd/shared)
├─ supabase/migrations/     versioned SQL migrations (baseline, merchandising, roles, delivery/COD)
├─ research/                collection/curation notes + published seed catalog
├─ docs/                    blueprint, AI evaluation, prompt log, banner, screenshots
├─ scripts/research/        Python research collectors/curators (not app runtime)
└─ .github/                 CI workflow, issue/PR templates, Dependabot, CODEOWNERS
```

## Getting started

### Prerequisites

- **Node.js 24+** and **pnpm 12+** (`corepack enable && corepack prepare pnpm@12.15.0 --activate`)
- **Supabase CLI** linked to a hosted project — Docker is not required
- Optional for local work: an OpenAI API key and Stripe test keys. The default offline providers (`LLM_PROVIDER=mock`, `PAYMENT_PROVIDER=mock`) work without them.

### Run locally

```bash
git clone https://github.com/Atik203/rigbd.git
cd rigbd
pnpm install
cp .env.example .env.local      # fill in Supabase, JWT and optional OpenAI / Stripe keys

supabase link --project-ref <project-ref>
supabase db push --remote --password "$DB_PASSWORD" --yes

ALLOW_DEMO_SEED=true pnpm seed   # 1,655-SKU catalog, demo accounts, banners and offers (explicit opt-in)
pnpm dev:api                     # http://localhost:4000/api/v1/health
pnpm dev:web                     # http://localhost:3000
```

### Environment variables

See [`.env.example`](.env.example) for the complete, commented template.

| Group | Variables | Notes |
|---|---|---|
| Database | `DATABASE_URL`, `DB_PASSWORD`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Hosted Supabase project; the API connects over Postgres |
| Web ↔ API | `API_INTERNAL_URL`, `WEB_ORIGIN`, `PORT` | The web app rewrites `/api/*` to the API origin |
| Auth | `JWT_SECRET`, `JWT_REFRESH_SECRET` | Long random strings; JWT is stored in an httpOnly cookie |
| Google OAuth | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional — enables **Continue with Google** on login/register; redirect URI is `{WEB_ORIGIN}/api/v1/auth/google/callback` |
| AI | `OPENAI_API_KEY`, `OPENAI_MODEL`, `LLM_PROVIDER` | `gpt-6-luna` + `openai` in production; `mock` offline |
| Payments | `PAYMENT_PROVIDER`, `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` | `stripe` in production (fail-closed); `mock` offline only |
| Images | `IMAGE_MODE`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `reference` hotlinks for development; move to licensed storage before public launch |
| Demo seeds | `DEMO_ADMIN_*`, `DEMO_MANAGER_*`, `DEMO_STAFF_*`, `DEMO_CUSTOMER_*`, `ALLOW_DEMO_SEED` | Used by seed scripts; `pnpm seed` and `seed:team` refuse to run unless `ALLOW_DEMO_SEED=true` is set for that command |

Never commit `.env.local` or real keys — see [SECURITY.md](SECURITY.md).

### Google sign-in setup

Google OAuth uses the server-side **Authorization Code** flow through the web origin (`{WEB_ORIGIN}/api/v1/auth/google/start` → Google → `{WEB_ORIGIN}/api/v1/auth/google/callback`), so the same httpOnly session cookie is used as password login. Scopes are limited to `openid email profile`.

1. In **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID (Web application)**, add:
   - **Authorized JavaScript origins:** `http://localhost:3000`, `https://rigbd-web.vercel.app`
   - **Authorized redirect URIs:** `http://localhost:3000/api/v1/auth/google/callback`, `https://rigbd-web.vercel.app/api/v1/auth/google/callback`
2. Copy the Client ID and Client secret into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (`.env.local` locally, Vercel project `rigbd-api` → Production). Set `WEB_ORIGIN` to the public web origin (`https://rigbd-web.vercel.app` in production, `http://localhost:3000` locally).
3. If the OAuth consent screen is in **Testing** mode, add the Google accounts you want to test with as test users (or publish the app).

New Google users are created as `customer` with no local password; existing accounts with the same **verified** Google email are linked automatically, while deactivated accounts and conflicting Google links are rejected with a clear error on `/login?error=google_*`. The Google button redirects back with `?error=google_unavailable` when the credentials are not configured.

## Demo accounts

`pnpm seed` and `pnpm seed:team` create demo accounts from the `DEMO_*` keys in `.env.local` (`.env.example` ships placeholders — use unique strong passwords). Both scripts refuse to run unless `ALLOW_DEMO_SEED=true` is set explicitly for that command (on PowerShell: `$env:ALLOW_DEMO_SEED='true'; pnpm seed`), so an accidental run can never overwrite production accounts. They also refuse to run without the passwords; no live passwords are stored in this repository or printed in this README.

| Role | Email | Access |
|---|---|---|
| Customer | `customer@rigbd.demo` | Storefront, Build Advisor, cart/checkout, own orders, invoices and builds |
| Staff | `staff@rigbd.demo` | `/admin/orders` fulfilment queue only |
| Manager | `manager@rigbd.demo` | Staff access + dashboard, products, offers and banners |
| Admin | `admin@rigbd.demo` | Everything + Team & roles (`/admin/users`) |

The older `seller1..4@rigbd.demo` accounts remain only as hidden internal inventory placeholders (the single-vendor role migration moved them to `staff`); they are seeded inactive with random passwords and cannot sign in. RigBd has no external sellers.

## API overview

All endpoints are under `https://rigbd-api.vercel.app/api/v1` (or `/api/v1` through the web origin) and return `{ "ok": true, "data": ... }` or `{ "ok": false, "error": { "code", "message", "details" } }`. Authentication uses an httpOnly cookie; every request re-checks the user's role and active flag in the database.

| Area | Endpoints | Access |
|---|---|---|
| Health | `GET /health` | Public |
| Auth & profile | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/session`, `GET /auth/me`, `PATCH /users/me`, `GET /auth/google/start` → Google, `GET /auth/google/callback` | Public / Google redirect / signed-in |
| Addresses | `GET/POST /users/me/addresses`, `PATCH/DELETE /users/me/addresses/:id` | Signed-in |
| Catalog | `GET /categories`, `GET /products` (search, category, comma-separated `brand`, `spec.<key>` facets, price/rating/stock/offer filters, sort, pagination), `GET /products/sitemap` (lightweight slug + `updated_at` index for `sitemap.xml`), `GET /catalog/facets` (category-aware brands + spec/price/rating/availability facets with disjunctive counts), `GET /products/:slug`, `GET /brands`, `GET /search/suggest`, `GET /banners`, `GET /merchandising/home`, `POST /products/:id/reviews` | Public (signed-in for reviews); public GETs send `Cache-Control` for Vercel's CDN |
| Cart | `GET /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:id`, `DELETE /cart` | Signed-in |
| Checkout & payments | `POST /checkout` (Cash on Delivery or online + delivery zone; honours the `Idempotency-Key` header and replays the same order with payment resumed on retry), `POST /payments/webhook/stripe` (signed; `payment_intent.succeeded` / `payment_intent.payment_failed` / `charge.refunded` with `webhook_events` dedupe), `POST /orders/:id/pay` (resume or recreate PaymentIntent; allowed for `unpaid` and `failed` orders), `POST /orders/:id/sync-payment`, `POST /orders/:id/cancel` (cancels open intent / refunds paid order and records the refund ledger row) | Signed-in / Stripe |
| Orders | `GET /orders` (hydrated in fixed queries, no N+1), `GET /orders/:id` (events, returns, refunds, refundable balance), `GET /orders/:id/invoice` (PDF), `POST /orders/:id/returns` (delivered items; `403`/`409` on not delivered / open request / limit) | Owner or team (team sees internal notes) |
| Build Advisor | `POST /builds/extract` (rate-limited), `POST /builds`, `GET /me/builds`, `GET /builds/:slug`, `PATCH/DELETE /builds/:id`, `POST /builds/:id/duplicate`, `POST /builds/:id/swap-options`, `POST /builds/:id/swap`, `POST /builds/:id/add-to-cart` | Public share pages; owner for mutations |
| Manual PC Builder | `POST /builds/check` (live C1-C12 + wattage + missing parts; `ram`/`storage` accept a UUID or ordered UUID[] up to 4), `POST /builds/parts` (compatible candidate chooser with spec facets; `mode: replace\|add` + `slotIndex` for extra RAM/storage), `POST /builds/manual` (save a verified manual build with `build_items.position`) | Public check/parts; signed-in to save |
| Admin — team | `GET/POST /admin/users`, `PATCH /admin/users/:id`, `POST /admin/users/:id/reset-password` | Admin |
| Admin — catalog & merchandising | `GET /admin/products`, `GET/PATCH /admin/products/:id`, `GET/POST/PATCH/DELETE /admin/banners`, `GET /admin/stats` | Manager, admin |
| Admin — fulfilment | `GET /admin/fulfilment`, `PATCH /admin/fulfilment/:id/status`, `GET /admin/orders`, `GET /admin/orders/:id` (buyer + internal events + refunds), `POST /admin/orders/:id/refunds` (partial/full, item-based or amount), `POST /admin/orders/:id/notes` (internal), `GET /admin/returns`, `PATCH /admin/returns/:id` (`approve` / `reject` / `receive` / `refund` / `cancel`) | Staff, manager, admin |

## AI Build Advisor & RigCheck

```text
free-text request (EN / BN / Banglish)          or          pick parts in /pc-builder
        │                                                               │
        ▼                                                               │
OpenAI intent extraction ── strict JSON schema, Zod, prompt v2          │
        │                     (rate limit 10/10 min · 60/day)            │
        ▼                                                               │
User confirms / edits intent                                            │
        │                                                               │
        ▼                                                               ▼
Deterministic beam builder ────────────────────────────  server-annotated part chooser
        │                                                 (compatible only by default)
        └──────────────────────────┬────────────────────────────────────┘
                                   ▼
               RigCheck — 12 structured rules (C1–C12)
        socket · RAM type · form factor · GPU clearance · cooler socket/clearance
        PSU wattage + GPU recommendation · PSU form factor · storage interface
        required parts · stock · budget
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        ▼                          ▼                          ▼
  swap parts (AI)           save / My builds            add all to cart
  or pick manually          share public page           (re-validated stock)
```

**Evaluation (`gpt-6-luna`, 30 scenarios — full table in [`docs/ai-evaluation.md`](docs/ai-evaluation.md))**

| Metric | Result | Target |
|---|---|---|
| Budget extraction accuracy | 100% (28/28) | ≥ 95% |
| Primary-use accuracy | 100% (29/29) | ≥ 90% |
| Brand preference recall / precision / F1 | 100% (4/4) / 100% / 100% | tracked |
| Clarification on missing fields | 100% (2/2) | ≥ 90% |
| Bangla / Banglish budget accuracy | 100% (5/5) | ≥ 90% |
| Schema-valid responses | 100% (30/30) | 100% |
| Latency p50 / p95 | 1,548 ms / 3,110 ms | tracked |
| Tokens (avg per call / total) | 2,055 / 61,664 | tracked |

The eval includes vague requests, an impossible ৳5,000 gaming budget, "1.5 lakh" numerals, comma-formatted budgets, multi-use phrasing, peripherals and an injection attempt. All 30 responses used strict `json_schema` outputs with zero fallbacks. Downstream guarantees are enforced by the deterministic builder and the RigCheck unit tests, not by the model. A mock-provider eval gate runs in CI via `pnpm test`.

## Delivery, payments & orders

- **Delivery zones** — Inside Dhaka **৳80**, Outside Dhaka **৳130**. The zone is chosen in the cart/checkout or inferred from the district; the order stores its zone.
- **Cash on Delivery** — default option. Orders are created unpaid with provider `cod`, skip PaymentIntent, and are marked paid automatically when the fulfilment status reaches `delivered`. Staff cancellations restock items.
- **Pay online** — Stripe test-mode PaymentIntent. The webhook is signature-verified and checks order reference, amount and currency; returning from Stripe triggers an immediate reconcile; short polling covers webhook lag. Unpaid online orders can be resumed from **Pay now** on the order page, reusing the existing PaymentIntent where possible.
- **Cancellation** — customers can cancel before delivery. Cancelling an unpaid online order cancels the open PaymentIntent; cancelling a paid Stripe order issues a real refund (cancellation aborts if the refund fails). Cancelled orders are never marked paid.
- **Fulfilment** — `placed → confirmed → packed → shipped (tracking required) → out_for_delivery → delivered`, managed from the staff queue at `/admin/orders`.
- **Invoice PDF** — `GET /api/v1/orders/:id/invoice` returns an A4 PDF with items, totals, payment/COD status stamp, delivery address, delivery zone and tracking details (amounts labelled `BDT`).

## Roles & access

| Role | Console access | Notes |
|---|---|---|
| `customer` | Storefront, Build Advisor, own orders/builds | Default role on registration |
| `staff` | `/admin/orders` (fulfilment queue) | Redirected to the queue after login; no catalog or team access |
| `manager` | Staff access + `/admin` dashboard, products, offers, banners | Cannot manage team accounts |
| `admin` | All of the above + `/admin/users` Team & roles | Creates staff/manager/admin accounts, changes roles, resets passwords, deactivates accounts |

- `requireAuth` reloads `role` and `is_active` from the database on every request, so demotion or deactivation takes effect immediately.
- Admins cannot demote themselves or remove the last remaining admin.
- Legacy `/seller/*` routes and `/admin/sellers` redirect into the single-vendor surfaces.

## Quality & testing

```bash
pnpm typecheck                         # shared + api + web (TypeScript strict)
pnpm lint                              # ESLint for apps/web
pnpm test                              # Vitest: 63 tests (RigCheck/builder, facets, OAuth, API errors, order/refund helpers, mock eval gate)
pnpm build                             # shared → api → web production builds
pnpm --filter @rigbd/api eval:ai       # 30-scenario live intent-extraction eval
pnpm --filter @rigbd/api seed:merch    # idempotent banners / offers / category copy seed
$env:ALLOW_DEMO_SEED='true'; pnpm --filter @rigbd/api seed:team   # explicit demo team seed
```

- **CI** (`.github/workflows/ci.yml`) runs typecheck, lint, unit tests and a production build on every push and pull request; `codeql.yml` runs CodeQL `security-extended` analysis for JavaScript/TypeScript on pushes, PRs and weekly.
- **Dependencies & repo security** — Vitest 5.1.2 with **0 open Dependabot alerts**; GitHub secret scanning + push protection, Dependabot security updates and private vulnerability reporting are enabled. `production` is protected (required `typecheck-build`, no force-push/deletion, enforced for admins).
- **Unit tests** cover every RigCheck rule (C1–C12, plus multi-RAM/storage kit type and M.2/SATA slot counting), partial builds, wattage/PSU targets, chooser compatibility annotations, part descriptions, the deterministic builder, an offline mock-eval gate, Google OAuth state/redirect helpers, catalog facet parsing/matching/disjunctive counts, API error sanitisation/request ids and order refund/return-workflow helpers — 63 tests across `apps/api/src/builds/rigcheck.test.ts`, `apps/api/src/ai/eval.mock.test.ts`, `apps/api/src/google-oauth.test.ts`, `apps/api/src/catalog-facets.test.ts`, `apps/api/src/http.test.ts` and `apps/api/src/orders-helpers.test.ts`.
- **API & E2E verification** — endpoint suites cover COD/zone/online payments, the builder (39 checks) and catalog facets/filters (37 Playwright checks across desktop + 375 px mobile); Playwright runs cover the full builder journey, auth pages/toasts and the catalog filter flows at 1280 px and 375 px.
- **AI eval** runs against the real model and regenerates `docs/ai-evaluation.md`.
- **Release verification** includes API smoke suites for COD/zone/online-payment flows and Playwright checks across storefront, checkout, order pages, invoice downloads, admin and role guards; smoke checks are run against the production deployment after every release.

## Deployment

| Piece | Where | Notes |
|---|---|---|
| Web | Vercel project `rigbd-web` | Root `apps/web`; rewrites `/api/*` to the API via `API_INTERNAL_URL` |
| API | Vercel project `rigbd-api` (alias `rigbd-api.vercel.app`) | Root `apps/api`, region `sin1`, `api/index.ts` serverless entry |
| Database | Hosted Supabase project | Schema changes via `supabase db push --remote` |
| Payments | Stripe | Webhook endpoint: `POST /api/v1/payments/webhook/stripe` |
| AI | OpenAI | `OPENAI_MODEL=gpt-6-luna`, `LLM_PROVIDER=openai` |

- **Branching** — `production` is the Vercel production branch for both projects; `main` is kept in sync with `production` (`git push origin production:main`) after each release. Both branches are protected; `production` requires the `typecheck-build` CI check, blocks force-push/deletion and is enforced for admins, so releases merge via a PR to `production` and direct pushes are rejected by design.
- **Only `production` builds** — preview deployments are disabled on both Vercel projects (`previewDeploymentsDisabled: true`), so pushes to `main` or Dependabot branches never trigger Vercel builds and no preview URLs are created; syncing `main` only runs GitHub Actions CI.
- **Web security headers** — `apps/web/proxy.ts` sets a per-request nonce Content-Security-Policy for HTML (framework scripts, the theme bootstrap and JSON-LD carry the nonce; Stripe.js/Elements are allowed on the checkout flow); `next.config.ts` adds `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and limits `next/image` to the 7 catalog image hosts + `*.supabase.co`. API responses carry `x-request-id`; 5xx responses return a generic message + `requestId` and log details server-side only.
- **Reviews & seeds** — reviews require a delivered, non-refunded order item for the product and are limited to one per customer/product (unique index); `pnpm seed` / `seed:team` refuse unless `ALLOW_DEMO_SEED=true` is set.
- **Low-invocation rendering** — public SSR reads use Next's Data Cache (`apiServerCached`: 60–300 s; `/sitemap.xml` is prerendered ISR with `revalidate = 3600`) and public API GETs send `Cache-Control: public, max-age=0, s-maxage=…, stale-while-revalidate=…` so Vercel's CDN absorbs traffic bursts. User-specific reads (session, cart, orders, private builds, admin) remain `no-store`.
- **Live** — storefront at <https://rigbd-web.vercel.app/>, API health at <https://rigbd-api.vercel.app/api/v1/health>.
- **Pooler note** — keep `max: 1` and `serializeSql()` in `apps/api/src/db.ts` while the API connects through Supabase's transaction pooler.
- **Pre-launch checklist** — seeded demo credentials were rotated after the repo went public (legacy staff deactivated, JWT secrets rotated; seed scripts now read `DEMO_*_PASSWORD` from `.env.local` and need `ALLOW_DEMO_SEED=true`), `robots.ts`/`sitemap.ts` + structured data are live, and Wave 1 hardening is deployed (nonce CSP + security headers, request ids + sanitized errors, verified-purchase reviews, CodeQL, protected branches). Still to do: replace hotlinked reference images with licensed assets in Supabase Storage, rotate Vercel env secrets after the 26–28 Dec unauthorized commit incident (see `CHANGELOG.md`), and finish the returns/RMA + audit-log work in the roadmap. Security features (secret scanning, push protection, Dependabot security updates, private vulnerability reporting) are enabled on GitHub.

## Roadmap

**Overall blueprint completion: ~86%** (weighted by core scope; see the scorecard in [`ROADMAP.md`](ROADMAP.md)). The prioritized backlog with acceptance criteria lives in [`ROADMAP.md`](ROADMAP.md).

| Horizon | Focus |
|---|---|
| ✅ Shipped | Single-vendor roles + team console, **Google OAuth** (login + register), storefront redesign v2 + 3D hero + Spec Bench, **catalog v3 category-aware facets**, Sonner toasts, AI Build Advisor, zone delivery + Cash on Delivery, checkout v2, orders/order detail v2, PDF invoices, Pay now retry, Stripe hardening, **Manual PC Builder + Build Advisor v2** (part chooser, live C1–C12 RigCheck, wattage/PSU, drafts, save/share/remix, My builds, prompt v2, structured outputs, rate limits, eval v2), **SEO** (`robots.txt`, `sitemap.xml` 1,679 URLs, JSON-LD, OG/Twitter, canonicals, noindex private pages), public-repo security hardening, **invocation reduction** (Next Data Cache, CDN cache headers, static-ISR sitemap via lightweight product index), production-only Vercel deploys (previews disabled), **documentation overhaul** (architecture, blueprint, roadmap, demo script, data sources, prompt library), **Wave 1 hardening** (nonce CSP + security headers, restricted image hosts, request ids + sanitized API errors, verified-purchase reviews, `ALLOW_DEMO_SEED` guard, CodeQL, protected `production`), **PC Builder multi-RAM/storage** (up to 4 kits/drives, `build_items.position`, slot-aware RigCheck), **Wave 2A commerce** (checkout idempotency, failed/pending payment states, dated order events, N+1 fix, returns/RMA queue, partial refunds + refund ledger, webhook failed/refunded + dedupe) |
| 🔜 Next | Returns/RMA + staff partial refunds, dated order events, checkout idempotency, 3DS states; ops depth (audit log, permissions map, categories/spec CRUD, reviews moderation, product edit + image uploads, password reset); CI integration + Playwright suites; trust pages + account center; Google Search Console submission, demo video + slides, portfolio pack, licensed image migration |
| 🧭 Then | Messaging/support inbox, price history/alerts, compare tray, wishlist, community build gallery, analytics, observability, scale hardening |

## Documentation

| Document | What it covers |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | As-built system: components, flows, caching layers, security, failure modes, key decisions |
| [`docs/PROJECT_BLUEPRINT.md`](docs/PROJECT_BLUEPRINT.md) | Product scope, requirements, GED 1005 rubric mapping, scorecard, risks |
| [`ROADMAP.md`](ROADMAP.md) | Status scorecard, prioritized backlog, sprint plan, watch items, definition of done |
| [`docs/PROMPTS.md`](docs/PROMPTS.md) | Prompt log, expert-refine workflow, enhanced prompt library, shipped product prompts |
| [`docs/ai-evaluation.md`](docs/ai-evaluation.md) | 30-scenario intent-extraction evaluation results |
| [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) | 3-minute live demo script, 5-minute extension, Q&A notes and fallbacks |
| [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md) | Catalog provenance, spec verification rules, licensing and data policy |
| [`CHANGELOG.md`](CHANGELOG.md) | Notable changes, Keep a Changelog format |
| [`AGENTS.md`](AGENTS.md) | Operating guide for AI agents and contributors (rules, commands, invariants) |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`SECURITY.md`](SECURITY.md) · [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) | Contribution workflow, vulnerability reporting, community expectations |

## Data, licensing & credits

Full provenance, verification rules and data policy: [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md).

- **Seed catalog** — `research/raw/seed_catalog_v3.json`: 1,660 entries imported, 5 parse-artifact SKUs deactivated and 1 price repaired, leaving **1,655 active SKUs**. Specs were collected from public product listings and cross-checked; see [`research/SEED_CATALOG_V3.md`](research/SEED_CATALOG_V3.md) and [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md). Launch offers lower 12 products from their original catalog price (`compare_at_price`).
- **Product images** — development uses reference URLs to public storefronts. Replace them with licensed or permitted images (Supabase Storage bucket `product-images`) before public launch; no third-party marketing copy or images are republished as RigBd's own.
- **Trademarks** — product names and brands belong to their respective owners. RigBd is an independent academic/portfolio project and is not affiliated with or endorsed by any brand or retailer.
- **Course context** — built for GED 1005 (AI Literacy and Prompt Engineering) at United International University; AI is used only for intent extraction and every prompt is logged in [`docs/PROMPTS.md`](docs/PROMPTS.md).

## Contributing & security

Contributions, bug reports and suggestions are welcome. Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for setup, branch/commit conventions and the checks required before opening a PR, and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) for community expectations.

Please report security issues privately — see [`SECURITY.md`](SECURITY.md). Do not open a public issue for vulnerabilities or paste secrets into issues/PRs.

## License

Released under the [MIT License](LICENSE). © 2026 Atikur Rahaman.
