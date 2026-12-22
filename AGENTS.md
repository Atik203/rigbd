# AGENTS.md — RigBd agent guide

> Read this first. Keep changes small, verify before claiming done, and log
> every AI-assisted session in `docs/PROMPTS.md` (expert-refine workflow there).
> This file is the stable context cache: prefer pointers/summaries over
> loading large data files (see "Context economy" below).

## Mission

RigBd is a multi-vendor tech shop (Next.js + Express + Supabase) whose flagship
feature is a PC **Build Advisor**: free-text request → OpenAI extracts structured
intent (the *only* AI step) → user confirms → deterministic builder + RigCheck
compatibility engine selects verified parts → cart/checkout. Full plan:
`docs/PROJECT_BLUEPRINT.md` (read the relevant section, not the whole file).

## Current state (2026-12-22)

- **Phases 0–3 done + pushed** (private repo `Atik203/rigbd`, CI green):
  monorepo + Supabase baseline, identity/catalog (1,660 seeded SKUs), commerce
  (cart/checkout/Stripe+mock payments/orders), Build Advisor (mock/OpenAI intent
  extraction + deterministic RigCheck builder, eval 100% budget/use on mock).
- **Next: Phase 4** — Socket.IO messaging + seller/admin dashboard polish.
- Seed catalog v3: **1,660 SKUs, zero missing required specs**
  (`research/raw/seed_catalog_v3.json`; summary `research/SEED_CATALOG_V3.md`).
  Research pool (2,323 products) stays in `research/raw/full_pool.json` (gitignored).
- Demo accounts: customer/admin/seller1–4 `@rigbd.demo` (passwords on the login page).

## Repo map

```text
apps/web/            Next.js app (App Router, Tailwind v4, shadcn components in components/ui/)
apps/api/            Express + TS API (src/index.ts = health only in Phase 0; modules land per phase)
packages/shared/     zod schemas + ApiResult types (@rigbd/shared)
supabase/            CLI config + migrations/ (hosted project only; Docker/locals not used)
research/            Collection/curation pipeline (scripts/research/) + summaries
docs/                PROJECT_BLUEPRINT.md, PROMPTS.md
scripts/research/    Python research collectors/curators (not app runtime)
```

## Commands

| Task | Command |
|---|---|
| Install | `pnpm install` |
| Dev web / api | `pnpm dev:web` (3000) / `pnpm dev:api` (4000, `tsx watch`) |
| Typecheck (all) | `pnpm typecheck` |
| Build (all) | `pnpm build` |
| Web lint | `pnpm --filter @rigbd/web lint` |
| Health check | `GET http://localhost:4000/api/v1/health` → `{ok:true,...}` |
| Migration push | `supabase db push --remote --password $PW --yes` (PW from `.env.local` `DB_PASSWORD`) |
| Migration verify | `$env:SUPABASE_DB_PASSWORD=$PW; supabase migration list --remote` |

## Architecture invariants

- **Stack:** Next.js (App Router) + TS + Tailwind + shadcn/ui · Express + TS +
  Socket.IO (chat, Phase 4) · Supabase Postgres/Storage · Stripe test mode ·
  OpenAI API (intent extraction only; `LLM_PROVIDER=mock` for dev/CI).
- **API envelope:** `{ ok: true, data }` / `{ ok: false, error: { code, message } }`
  (see `@rigbd/shared`). Validate every input with zod. REST is versioned `/api/v1`.
- **Database:** hosted Supabase only (no Docker locally). Schema changes are
  migrations in `supabase/migrations/` — never hand-edit the remote DB.
  RLS is enabled with no public policies: the API (service role / direct
  Postgres) is the only door. Payment/order/stock writes must be transactional.
- **AI boundary (hard rule):** the LLM only parses free text → intent JSON
  (enum/range-constrained). It never selects products, sees catalog/prices,
  or writes to the DB. Deterministic builder + RigCheck (blueprint §4.3)
  select and prove compatibility. Guided-form path works with zero AI.
- **Images:** `IMAGE_MODE=reference` (demo hotlink of `image_reference_url`
  with source credit) vs `licensed` (Supabase Storage bucket
  `product-images`). Public deploy must use licensed/permitted images.
  Never copy retailer/manufacturer photos or marketing copy into the repo.

## Data & seed assets (context economy)

- **Use summaries first:** `research/SEED_CATALOG_V3.md` (counts), then
  `research/raw/seed_catalog_v3.json` only for the slice you need.
  Do **not** load `full_pool.json` (2,323 products) into context wholesale —
  use `python scripts/research/summary_pool.py` or filter in code.
- Seed import (Phase 1) consumes `seed_catalog_v3.json`: items carry
  `rigcheck_specs`, `specs_raw`, `missing_fields` (must be `[]` to publish),
  `seller_slot` (0–3 demo shops), `image_reference_url`, `web_fill_source`.
- Research scripts are documented in `research/SEED_CATALOG_V3.md` history and
  `docs/PROMPTS.md`; raw dumps under `research/raw/` are gitignored except
  `seed_catalog_v3.json`.

## Design system (frontend) — "solder mask & silkscreen"

- Tokens in `apps/web/app/globals.css`: light = silkscreen paper (`--background
  #f1f4ed`, ink `#0e231b`, copper `--primary #a65a0b`); dark = solder-mask green
  (`--background #0a2219`, card `#0f2e23`, copper `#eeb24c`); plus `--success`,
  `--warning`, `--board`, `--trace`. Utilities: `.font-display`, `.tag`
  (Rajdhani technical labels, sentence case), `.tabular`, `.field`,
  `.trace-rule`, `.board-in`.
- Fonts (next/font in `app/layout.tsx`): **Saira Condensed** (`font-display`,
  headings, natural case), **Hind Siliguri** (`font-sans`, covers Bangla+Latin —
  the UI has a Bangla tagline and Bangla hero line), **Rajdhani** (`font-mono`
  in Tailwind — prices, ref designators, dates via `tabular`).
- Visual language: PCB motifs (chip-mark logo `components/chip-mark.tsx`,
  `components/board-traces.tsx` routing SVG, pad-ring bullets, BOM table with
  U1/J1/PS1 refs), no ALL-CAPS tracked eyebrows, no emoji, no hard shadows, no
  numbered badges unless the content is a real sequence. Avoid generic AI-design
  tells (cream+terracotta, accent-word headlines, dotted meta strings, arrow-
  suffixed links).
- Copy is production-tone: no "demo/illustrative" text in the UI. Footer is
  `components/site-footer.tsx` (brand, Shop/Build/Account columns, services strip).
- Theme: `components/theme-toggle.tsx` (useSyncExternalStore + MutationObserver),
  inline init script in layout head sets `.dark` from `localStorage(rigbd-theme)`
  or system preference before paint, theme-color light `#f1f4ed` / dark `#0a2219`.
  Use tokens only (`bg-card`, `text-muted-foreground`, `border-border`,
  `text-success`, `bg-warning/10`, `text-primary`).
- Images: always `components/product-image.tsx` (next/image, explicit
  width/height, branded fallback on 403/404; `compact` for small thumbs).
  Wrappers must be `relative` + fixed aspect/size. Reference-image hotlinks can
  403 (placeholder shows). Never copy retailer photos.
- Forms: inputs inside `<form onSubmit>` (Enter submits); labels/aria; async
  results in `aria-live`. `app/not-found.tsx`, `app/icon.svg` branded.
  `components/ui/button.tsx` variants are the only button styles.

## Deployment (live)

- Web: Vercel project `rigbd-web` (root `apps/web`, framework nextjs), env
  `API_INTERNAL_URL=https://rigbd-api-atikurrahaman0304gmailcoms-projects.vercel.app`.
- API: Vercel project `rigbd-api` (root `apps/api`, region `sin1`, framework
  null, `apps/api/vercel.json` rewrites `/*` → `api/index.ts`; `public/`
  placeholder satisfies the static output dir check). Env lives in Vercel
  project settings (same keys as `.env.local`). Stripe webhook endpoint
  registered at `https://rigbd-api-…vercel.app/api/v1/payments/webhook/stripe`.
- CLI: run `vercel --prod --yes` from the repo root with root `.vercel` linked
  to the target project (`vercel link --yes --project rigbd-web|rigbd-api
  --scope atikurrahaman0304gmailcoms-projects`). Both projects are connected to
  GitHub `Atik203/rigbd` (pushes to main can trigger deploys).
- DB options (`apps/api/src/db.ts`): `prepare:false` (Supabase transaction
  pooler) and `ssl:"require"` for non-localhost hosts.

## Conventions

- TypeScript strict everywhere; shared schemas in `@rigbd/shared`; no `any`
  without a comment explaining why.
- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`,
  `test:`). Small PRs; update `docs/PROMPTS.md` in any PR that used AI help.
- UI: shadcn/ui components via `components.json` aliases (`@/components/ui`),
  lucide icons only (no emoji in UI), mobile-first responsive.
- Auth: `GET /api/v1/auth/session` → `{user|null}` always 200 (use for UI state);
  `/auth/me` is the 401-returning strict check. Client helper `getSession()` in
  `lib/api.ts`.
- Builder scoring (`apps/api/src/builds/builder.ts`): per-use-category budget
  shares (`SHARES_GPU`/`SHARES_NO_GPU`), quality tiers (GPU tier map, iGPU
  heuristic for no-GPU builds, NVMe>SSD>HDD, efficiency tiers), soft brand
  bonuses + hard GPU-brand filter for NVIDIA/Radeon/Arc, form-factor soft
  filter, beam of 28. RigCheck stays the only hard-truth validator.
  Simulate against DB: `pnpm --filter @rigbd/api exec tsx src/builds/simulate.ts`.
- Data integrity: prices < ৳100 are parse artifacts (see
  `research/raw/price_fix_log.json`, `apps/api/src/seed/apply-price-fix.ts`).
- Runtime env (`.env.local`, gitignored): OpenAI (`LLM_PROVIDER=openai`,
  `OPENAI_API_KEY`, `OPENAI_MODEL`), Stripe test (`PAYMENT_PROVIDER=stripe`,
  `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`,
  `STRIPE_WEBHOOK_SECRET` from `O:\stripe.exe listen --print-secret`), JWT secrets.
  Webhook test: run `O:\stripe.exe listen --forward-to
  http://localhost:4000/api/v1/payments/webhook/stripe` while confirming a PI.
- UI verification: `check_ui.mjs` from the senior-frontend skill (Playwright
  needed; temp install at `%TEMP%\opencode\pw` works with cwd there).
- Env: copy `.env.example` → `.env.local` (gitignored). Never commit secrets,
  never print keys/passwords in logs, PRs, or chat summaries.

## Hard rules

1. Never invent spec values (dimensions, TDP, sockets). If unverified, leave
   the field flagged/missing and say so — the no-gap seed rule.
2. Never republish scraped copy/images. Factual fields (names, specs, prices)
   may be collected politely (robots + rate limits); expression stays ours.
3. Verify before claiming done: typecheck + build + relevant endpoint/UI check.
4. Hosted Supabase mutations need explicit user approval + `--yes` (agent mode).
5. Keep `docs/PROMPTS.md` current (expert-refine workflow below).

## Prompt workflow (user → expert → log)

When the user gives a rough prompt: (1) silently refine it into a precise
expert prompt (goal, context, constraints, output, verification), (2) execute
the refined version, (3) log original (summarized) + refined + outcome in
`docs/PROMPTS.md`. See that file's workflow section.

## Context economy (max caching)

- This file + blueprint section numbers are the stable cache. Read only the
  blueprint section for your phase (§4 AI/RigCheck, §5 catalog, §8 data model,
  §9 API, §11 roadmap, §14 decisions).
- Prefer summary MDs over JSON; filter JSON in code (`summary_pool.py`,
  `list_missing.py`) instead of pasting dumps into context.
- Reuse existing scripts/modules before writing new ones
  (`scripts/research/`, `packages/shared`, `components/ui/`).
