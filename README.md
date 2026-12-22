# RigBd — Tech Shop & Custom PC Builder

A full-stack multi-vendor tech shop (Next.js + Express + Supabase) whose flagship
feature is a **Build Advisor**: describe a PC in plain language (English/Bangla/
Banglish), confirm the extracted intent, and get a compatibility-verified build
from real catalog parts. AI is scoped to one step — OpenAI intent extraction;
selection, pricing and compatibility are deterministic code.

**Status:** Phase 0 scaffold. See `docs/PROJECT_BLUEPRINT.md` for the full plan,
`research/SEED_CATALOG_V3.md` for the no-gap seed catalog (1,660 SKUs), and
`docs/PROMPTS.md` for the prompts log.

## Stack

| Layer | Choice |
|---|---|
| Web | Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui |
| API | Express + TypeScript + Socket.IO (Phase 4) |
| Database | Supabase Postgres (CLI migrations in `supabase/migrations/`) |
| AI | OpenAI API — intent extraction only (`mock` provider for dev/CI) |
| Payments | Stripe test mode (Phase 2) |

## Repo structure

```text
apps/web/        Next.js app
apps/api/        Express API (health endpoint in Phase 0)
packages/shared/ Shared zod schemas/types
supabase/        CLI config + migrations
research/        Data collection/curation (see SEED_CATALOG_V3.md)
docs/            Blueprint and project docs
```

## Setup (Phase 0)

```bash
pnpm install
supabase link --project-ref <your-project-ref>
supabase db push
cp .env.example .env.local   # fill keys (never commit .env.local)
pnpm dev:api                 # http://localhost:4000/api/v1/health
pnpm dev:web                 # http://localhost:3000
```

Demo catalog data lives in `research/raw/seed_catalog_v3.json`; the DB seed
script that imports it lands in Phase 1.
