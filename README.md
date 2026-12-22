# RigBd — Tech Shop & Custom PC Builder

A full-stack multi-vendor tech shop (Next.js + Express + Supabase) whose flagship
feature is a **Build Advisor**: describe a PC in plain language (English, Bangla or
Banglish), confirm the extracted intent, and get a compatibility-verified build
from real catalog parts. AI is scoped to one step — OpenAI intent extraction;
selection, pricing and compatibility are deterministic code.

**Live**

| | URL |
|---|---|
| Storefront | https://rigbd-web-atikurrahaman0304gmailcoms-projects.vercel.app |
| API | https://rigbd-api-atikurrahaman0304gmailcoms-projects.vercel.app/api/v1/health |

Built for **GED 1005 — AI Literacy and Prompt Engineering** (UIU) and extended as a
portfolio piece. See `docs/PROJECT_BLUEPRINT.md` for the full plan and decisions,
`docs/ai-evaluation.md` for the extraction evaluation, and `docs/PROMPTS.md` for
the prompts log.

## Stack

| Layer | Choice |
|---|---|
| Web | Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui-style primitives |
| API | Express 4 · TypeScript · Zod · postgres.js (Vercel serverless; Socket.IO chat in Phase 4) |
| Database | Supabase Postgres — CLI migrations in `supabase/migrations/` (Supabase Storage for licensed images) |
| AI | OpenAI API — intent extraction only (`LLM_PROVIDER=mock` for dev/CI) |
| Payments | Stripe PaymentIntents + signed webhook (test mode) with a mock fallback |
| UI type | Hind Siliguri (Bangla + Latin body), Saira Condensed (display), Rajdhani (numerals) |

## Features (as built)

- **Accounts** — register/login (bcrypt + httpOnly JWT cookie), profile, addresses; roles: customer, seller, admin.
- **Catalog** — 1,655 active products across 20 departments; search, category/brand/price/rating filters, sort, pagination; brand facets; product pages with spec sheets and reviews.
- **Cart & checkout** — server-side cart with stock caps; delivery ৳60 per seller, free over ৳50,000; per-seller sub-orders; Stripe PaymentIntent + webhook (idempotent), mock provider for offline dev.
- **Orders** — order history, per-seller status timeline (`placed → confirmed → packed → shipped → out_for_delivery → delivered`), tracking code/courier, cancel with restock.
- **Seller tools** — apply for a shop (admin approval), product CRUD with approval flow, stock updates, order status management.
- **Build Advisor** — free-text request → OpenAI intent extraction (strict JSON schema, EN/BN/Banglish) → user-confirmed intent → deterministic beam builder (budget-share scoring, GPU brand filter, iGPU rule for office builds) → **RigCheck** (12 compatibility/stock/budget rules) → swap parts → add whole build to cart → public share link.
- **Design** — "solder-mask & silkscreen" theme (PCB green + copper), light/dark toggle persisted with no flash, mobile-first, keyboard accessible, reduced-motion aware.

## Repo structure

```text
apps/web/            Next.js app (App Router, components, docs)
apps/api/            Express API (src/, seed scripts, evals, Vercel function entry in api/)
packages/shared/     Zod schemas + shared types (@rigbd/shared)
supabase/            CLI config + SQL migrations (applied to the hosted project)
research/            Collection/curation pipeline, seed catalog v3 (1,655 SKUs), summaries
docs/                PROJECT_BLUEPRINT, ai-evaluation, PROMPTS (prompts log)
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

pnpm seed                    # imports the 1,655-SKU catalog + demo accounts
pnpm dev:api                 # http://localhost:4000/api/v1/health
pnpm dev:web                 # http://localhost:3000
```

Seeded accounts (emails; passwords reset on re-seed):

| Role | Email | Password |
|---|---|---|
| Customer | `customer@rigbd.demo` | `Customer@1234` |
| Admin | `admin@rigbd.demo` | `Admin@1234` |
| Seller (4 shops) | `seller1..4@rigbd.demo` | `Seller@1234` |

## Useful commands

```bash
pnpm typecheck                  # shared + api + web
pnpm --filter @rigbd/web lint
pnpm --filter @rigbd/api test   # RigCheck + builder unit tests (vitest)
pnpm --filter @rigbd/api eval:ai  # 30-scenario intent-extraction eval → docs/ai-evaluation.md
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

- **Web** → Vercel project `rigbd-web` (root `apps/web`), env `API_INTERNAL_URL` → API production URL.
- **API** → Vercel project `rigbd-api` (root `apps/api`, region `sin1` near the Supabase project), rewrites `/*` → `api/index.ts` (Express app), env from the table above. Stripe webhook endpoint: `POST /api/v1/payments/webhook/stripe`.
- **Database** → hosted Supabase project; apply schema changes with `supabase db push --remote --yes`.

## Data and licenses

- Seed catalog: `research/raw/seed_catalog_v3.json` — 1,660 entries imported, 5 parse-artifact-price SKUs deactivated, 1 price repaired → **1,655 active**. Specs were collected from public product listings and cross-checked; see `research/SEED_CATALOG_V3.md`.
- Product images in development are reference URLs to public storefronts; replace with licensed or permitted images before public launch (plans: Supabase Storage bucket `product-images`).
- **License:** MIT (`LICENSE`). Product names belong to their owners; no affiliation.
