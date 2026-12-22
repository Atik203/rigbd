# RigBd — Tech Shop & Custom PC Builder

A full-stack **single-vendor** tech shop (Next.js + Express + Supabase, StarTech-style: one company, RigBd, sells and ships everything) whose flagship feature is a **Build Advisor**: describe a PC in plain language (English, Bangla or Banglish), confirm the extracted intent, and get a compatibility-verified build from real catalog parts. AI is scoped to one step — OpenAI intent extraction with `gpt-6-luna`; selection, pricing and compatibility are deterministic code.

**Live:** https://rigbd-web.vercel.app/

Built for **GED 1005 — AI Literacy and Prompt Engineering** (UIU) and extended as a
portfolio piece. See `docs/PROJECT_BLUEPRINT.md` for the full plan and status icons,
`ROADMAP.md` for what remains (including the Manual PC Builder), `docs/ai-evaluation.md`
for the extraction evaluation, and `docs/PROMPTS.md` for the core prompts log.

## Stack

| Layer | Choice |
|---|---|
| Web | Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · custom primitives in `components/ui` |
| 3D / interactive | three.js + @react-three/fiber — lazy-mounted on capable desktops, SVG poster fallbacks |
| API | Express 4 · TypeScript · Zod · postgres.js (Vercel serverless; Socket.IO chat planned) |
| Database | Supabase Postgres — CLI migrations in `supabase/migrations/` |
| AI | OpenAI API — intent extraction only (`gpt-6-luna`; `LLM_PROVIDER=mock` for dev/CI) |
| Payments | Stripe PaymentIntents + signed webhook (test mode) with a mock fallback |
| Type | Hind Siliguri (Bangla + Latin), Saira Condensed (display), Rajdhani (numerals) |

## Features (as built)

- **Storefront chrome** — category mega-menu header (PC Parts, Laptops & Monitors, Gaming Gear, Audio & Wearables), scoped search with keyboard-navigable suggestions, account menu, live cart badge, admin-managed top strip, mobile drawer + search overlay, deep footer.
- **Home page** — admin-managed hero carousel, live value strip, 20-department grid, current-offers rail, Build Advisor band, product tabs (Top rated / New arrivals / Under ৳15,000), department spotlights, promo cards, brand grid, FAQ. The hero includes an interactive 3D exploded **RigBd mainboard** (poster fallback on mobile / reduced motion / no WebGL).
- **Catalog** — 1,655 active products across 20 departments; department mastheads, sibling chips, sticky filter sidebar (search, department, brand, price presets, rating, stock), sort, active chips, pagination, offer filter (`deal=1`) and discount sort.
- **Product pages** — zoomable gallery on a board-green stage, offer pricing with countdown, key-spec tiles, quantity stepper + add-to-cart, delivery card ("Sold and shipped by RigBd"), sticky in-page nav, highlights, **Spec Bench** for GPUs and monitors (scroll-synced 3D schematic built only from real specs + fit/PSU/PPI meters), category spec stories and buying guides for other departments, full grouped spec sheet (collapsible, copy, print), review summary + filters + star review form, compare table with similar products, related products, recently viewed, mobile buy bar.
- **Merchandising & team console** — `/admin` (role-guarded): dashboard, banner CRUD (hero slides, promo cards, top strip, schedule window, themes), offers (regular/sale price + optional end date, end/restore), products moderation, **Orders & fulfilment** (confirm/pack/ship/deliver/cancel with restock), and **Team & roles** (admins create staff, manager or admin accounts, change roles, reset passwords, deactivate). 5 launch banners and 12 launch offers are seeded.
- **Accounts & roles** — register/login (bcrypt + httpOnly JWT cookie), profile & address APIs; single-vendor roles **customer, staff, manager, admin**, verified from the database on every request so role changes and deactivation apply immediately.
- **Cart & checkout** — server-side cart with stock caps and Inside Dhaka ৳80 / Outside Dhaka ৳130 delivery estimates; **checkout v2**: accessible form, saved or new address, delivery area, **Cash on Delivery or Pay online (Stripe)**, sticky order summary; single RigBd order with internal fulfilment records; Stripe PaymentIntent + signed webhook (amount/currency verified) with instant reconcile + short polling, open PaymentIntent cancelled on cancel, and a **Pay now** retry panel for pending orders.
- **Orders** — v2 order history (filter tabs, thumbnails, COD/payment badges, invoice links) and v2 order detail (step timeline, courier/tracking card, COD collect-on-delivery, cancel confirmation, Buy again, **invoice PDF download**); staff/manager/admin share the fulfilment queue at `/admin/orders` (tracking required to ship, cancel restocks, COD auto-marked paid on delivery).
- **Build Advisor** — free-text request → OpenAI intent extraction (strict JSON, EN/BN/Banglish, `gpt-6-luna`) → user-confirmed intent → deterministic beam builder (budget-share scoring, GPU brand filter, iGPU rule for office builds) → **RigCheck** (12 compatibility/stock/budget rules) → swap parts → add whole build to cart → public share link. The 30-scenario eval runs against the real model (`docs/ai-evaluation.md`). Manual PC Builder (StarTech-style part picker with live RigCheck) is the next flagship feature in `ROADMAP.md`.
- **Design** — "solder-mask & silkscreen" v2: cool silkscreen canvas, deep board-green bands, copper actions, Rajdhani numerals, PCB motifs, light/dark toggle persisted without flash, keyboard accessible, reduced-motion aware.

## Repo structure

```text
apps/web/            Next.js app (App Router, components, admin console)
apps/api/            Express API (src/, seed scripts, evals, Vercel function entry in api/)
packages/shared/     Zod schemas + shared types (@rigbd/shared)
supabase/            CLI config + SQL migrations (applied to the hosted project)
research/            Collection/curation pipeline, seed catalog v3 (1,655 SKUs), summaries
docs/                PROJECT_BLUEPRINT, ai-evaluation, PROMPTS (core prompts log)
ROADMAP.md           What remains: Manual PC Builder, checkout/order polish, RBAC depth, QA/docs
scripts/research/    Python research collectors/curators (not app runtime)
```

## Run locally

Prerequisites: Node 24+, pnpm 12+, Supabase CLI (linked to the hosted project). No Docker needed.

```bash
pnpm install
pnpm prepare                 # builds @rigbd/shared
supabase link --project-ref <ref>
supabase db push --remote --password <DB_PASSWORD> --yes
cp .env.example .env.local   # fill keys (never commit .env.local)

pnpm seed                    # imports the 1,655-SKU catalog + demo accounts + banners/offers
pnpm dev:api                 # http://localhost:4000/api/v1/health
pnpm dev:web                 # http://localhost:3000
```

Seeded accounts (passwords reset on re-seed; demo only — see `ROADMAP.md` P0 for production hardening):

| Role | Email | Password |
|---|---|---|
| Customer | `customer@rigbd.demo` | `Customer@1234` |
| Staff (fulfilment) | `staff@rigbd.demo` | `Staff@1234` |
| Manager (catalog/merch/orders) | `manager@rigbd.demo` | `Manager@1234` |
| Admin (everything + team) | `admin@rigbd.demo` | `Admin@1234` |

RigBd is single-vendor: there are no external seller accounts. The older `seller1..4@rigbd.demo` accounts were converted to internal `staff` accounts by the single-vendor role migration. `.env.local` also stores the demo credentials under `DEMO_*` keys for local workflows.

## Useful commands

```bash
pnpm typecheck                  # shared + api + web
pnpm --filter @rigbd/web lint
pnpm --filter @rigbd/api test   # RigCheck + builder unit tests (vitest)
pnpm --filter @rigbd/api eval:ai  # 30-scenario intent-extraction eval → docs/ai-evaluation.md
pnpm --filter @rigbd/api seed:merch  # banners, launch offers, category copy (idempotent)
pnpm --filter @rigbd/api seed:team   # demo manager + staff team accounts (idempotent)
pnpm build                      # shared → api → web
pnpm --filter @rigbd/api exec tsx src/builds/simulate.ts   # simulate builds against the DB
```

## Environment (`.env.example`)

Supabase (`DATABASE_URL`, keys), auth (`JWT_SECRET`, `JWT_REFRESH_SECRET`), OpenAI
(`OPENAI_API_KEY`, `OPENAI_MODEL`, `LLM_PROVIDER`), Stripe (`STRIPE_SECRET_KEY`,
`STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYMENT_PROVIDER`), and
`API_INTERNAL_URL` for the web app's `/api` rewrite. `IMAGE_MODE=reference` hotlinks
collected reference images for development; switch to licensed images in Supabase
Storage for production publishing.

## Deployment

- **Branches** — `production` is the Vercel production branch for both projects (pushes to `production` deploy production; `main` is kept in sync). Live storefront: https://rigbd-web.vercel.app/
- **Web** → Vercel project `rigbd-web` (root `apps/web`, framework Next.js), env `API_INTERNAL_URL` → API production URL.
- **API** → Vercel project `rigbd-api` (root `apps/api`, region `sin1`, rewrites `/*` → `api/index.ts`, builds `@rigbd/shared` before tracing the function). Stripe webhook endpoint: `POST /api/v1/payments/webhook/stripe`.
- **Database** → hosted Supabase project; apply schema changes with `supabase db push --remote --yes`. Queries are serialized per API process in `apps/api/src/db.ts` so Supavisor's transaction pooler never receives pipelined statements.

## Data and licenses

- Seed catalog: `research/raw/seed_catalog_v3.json` — 1,660 entries imported, 5 parse-artifact-price SKUs deactivated, 1 price repaired → **1,655 active**. Specs were collected from public product listings and cross-checked; see `research/SEED_CATALOG_V3.md`.
- Launch offers: `apps/api/src/seed/merchandising.ts` lowers 12 products from their original catalog price (kept as `compare_at_price`) with staggered end dates; the original catalog price is the regular price.
- Product images in development are reference URLs to public storefronts; replace with licensed or permitted images before public launch (plans: Supabase Storage bucket `product-images`).
- **License:** MIT (`LICENSE`). Product names belong to their owners; no affiliation.
