# AGENTS.md — RigBd agent guide

> Read this first. Keep changes small, verify before claiming done, push in
> small chunks (production + main), and keep `docs/PROMPTS.md` to core refined
> prompts (see "Prompt workflow" below). This file is the stable context cache:
> prefer pointers/summaries over loading large data files (see "Context economy").

## Mission

RigBd is a single-vendor tech shop (Next.js + Express + Supabase) with two ways
to build a PC: the **Manual PC Builder** (`/pc-builder`, pick parts slot by slot)
and the AI **Build Advisor** (`/build-advisor`, free-text request → OpenAI
extracts structured intent — the *only* AI step → user confirms → deterministic
builder + RigCheck compatibility engine) → save/share/remix → cart/checkout.
Full plan: `docs/PROJECT_BLUEPRINT.md` (read the relevant section, not the whole
file); remaining work: `ROADMAP.md`.

## Current state (2026-12-25)

- **Single-vendor store (23 Dec 2026):** RigBd sells its own inventory like
  StarTech — no external sellers, shops or payouts. Roles are **customer,
  staff, manager, admin**; `/admin/users` lets admins create staff/manager/admin
  accounts, change roles, reset passwords and deactivate accounts. Auth reloads
  role + `is_active` from the DB on every request. Legacy `sellers` rows remain
  as hidden internal inventory groups (cleanup in ROADMAP).
- **Manual PC Builder + Build Advisor v2 shipped (23 Dec 2026):** `/pc-builder`
  (8 slots, server-annotated chooser with spec facets, live C1–C12 RigCheck,
  wattage/PSU target, budget gauge, drafts in localStorage + `?parts=`, login
  preservation, save/share/remix, add-all-to-cart, `?pin=` from PDPs),
  `/account/builds` (My builds), public `/build/[slug]` v2 (visitor "Remix & add
  all to cart"), `POST /builds/check|parts|manual`, `POST /builds/:id/duplicate`,
  prompt v2 + strict `json_schema` outputs + per-user extract rate limits
  (10/10 min, 60/day) + token telemetry, eval v2 (30/30, 100% budget/use/schema,
  100% strict JSON schema, p50 1,548 ms). 46 unit tests on Vitest 5.1.2;
  API suite 39/39 and Playwright E2E 46/46 verified locally. Migration
  `20261223160000_builder_v2.sql` (`builds.source`, `pinned_product_id`,
  `ai_runs.user_id`). `checkBuildDetailed` in `rigcheck.ts` is the single source
  of truth; `validateBuild` wraps it; external/portable USB drives are rejected
  as system storage.
- **Full plan + status:** `docs/PROJECT_BLUEPRINT.md` uses status icons
  (✅ 🟡 ⛔ 🔁 🧭) and a ~83% scorecard; **ROADMAP.md** holds everything remaining
  (next: returns/RMA + partial refunds, order events, admin depth, committed
  integration/E2E, submission pack). Repo `Atik203/rigbd` is **public**.
- **Security (public repo):** never hardcode credentials. Seed scripts read
  `DEMO_*_PASSWORD` from `.env.local` and the legacy `seller1..4` accounts are
  seeded inactive with random passwords. Production demo credentials were
  rotated after the repo went public; JWT secrets rotated. GitHub secret
  scanning + push protection, Dependabot security updates and private
  vulnerability reporting are enabled.
- **SEO:** `apps/web/lib/seo.ts` holds `SITE_URL`, OG/Twitter and JSON-LD helpers;
  `app/robots.ts` + `app/sitemap.ts` serve `/robots.txt` and `/sitemap.xml`
  (hourly ISR, static fallback if API is down at build). Add `alternates.canonical`
  + OG/Twitter metadata on new public pages, keep `/admin`, `/account`, cart,
  checkout, orders and auth pages `noindex`, and use `jsonLdString()` for
  structured data. `NEXT_PUBLIC_SITE_URL` overrides the canonical origin.
- **Caching (25 Dec, invocation reduction):** public SSR reads use
  `apiServerCached()` in `apps/web/lib/api.ts` (`next: { revalidate: 60-300 }`);
  user-specific reads (session, cart, orders, private builds, admin) keep
  `apiServer()` (`no-store`). Public API GETs call `cachePublic(res, sMaxAge)`
  in `routes.ts` for Vercel CDN headers — never on authenticated routes.
  `/sitemap.xml` is static hourly ISR backed by `GET /api/v1/products/sitemap`
  (1,655 slug rows in one call); keep that route before `/products/:slug`.
- **Phases 0–3 done + live** (repo `Atik203/rigbd`, CI green — typecheck, lint,
  tests, build; README with banner/badges/screenshots): monorepo + Supabase
  migrations, identity/catalog (1,655 active SKUs of 1,660 imported), commerce
  (cart, zone delivery ৳80/৳130, Cash on Delivery + Stripe, checkout v2, orders
  v2 + PDF invoices), Build Advisor + Manual PC Builder, real-model eval in
  `docs/ai-evaluation.md`.
- **Storefront redesign v2 shipped** and live at https://rigbd-web.vercel.app/:
  chrome header with category mega menu + scoped search suggestions + cart badge
  + mobile drawer; merchandised home page with admin-managed hero/promo banners
  and live offers; 3D exploded mainboard hero; interactive product pages
  (Spec Bench 3D for GPU/monitor + RigCheck meters, category spec stories, full
  spec sheet, reviews, compare, recently viewed); catalog v2; deep footer.
- **Merchandising + team console**: `/admin` (dashboard, banners CRUD, offers,
  products, orders & fulfilment, team & roles) guarded by role; DB migration
  `20261222170000_merchandising.sql` (banners + products.deal_ends_at);
  `20261223120000_single_vendor_roles.sql` (roles customer/staff/manager/admin);
  5 seeded launch banners + 12 launch offers (`seed:merch`) + demo manager/staff (`seed:team`).
- **Deploy**: Vercel projects `rigbd-web` + `rigbd-api` deploy production only
  from the `production` branch; `main` is kept in sync for CI only. Preview
  deployments are disabled on both projects, so `main`/Dependabot pushes never
  trigger Vercel builds.
- **Next (ROADMAP.md):** returns/RMA + staff partial refunds, dated order events,
  checkout idempotency/3DS, RBAC audit log + ops depth, committed integration/E2E
  tests, docs pack + demo video, Google Search Console submission.
- Seed catalog v3: **1,660 SKUs, zero missing required specs**
  (`research/raw/seed_catalog_v3.json`; summary `research/SEED_CATALOG_V3.md`).
  Research pool (2,323 products) stays in `research/raw/full_pool.json` (gitignored).
- Seeded accounts: customer, staff, manager, admin `@rigbd.demo`. Seed scripts
  read `DEMO_*_PASSWORD` from gitignored `.env.local` and refuse to run without
  strong values; live production credentials were rotated after the repo went
  public and are never in docs. Legacy `seller1..4` are `staff` and seeded
  inactive with random passwords.

## Repo map

```text
apps/web/            Next.js app (App Router, Tailwind v4, SEO/JSON-LD helpers in lib/seo.ts, robots.ts + sitemap.ts, AI eval in docs/ai-evaluation.md)
apps/api/            Express + TS API (auth, catalog + facets, cart/checkout/payments, builds + RigCheck, OAuth, seed scripts)
packages/shared/     zod schemas + ApiResult types (@rigbd/shared)
supabase/            CLI config + migrations/ (hosted project only; Docker/locals not used)
research/            Collection/curation pipeline (scripts/research/) + summaries
docs/                PROJECT_BLUEPRINT.md, PROMPTS.md (log + enhanced prompt library), ai-evaluation.md, screenshots/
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
| AI real-model eval | `pnpm --filter @rigbd/api eval:ai` (loads env; writes `docs/ai-evaluation.md`) |
| Seed team accounts | `pnpm --filter @rigbd/api seed:team` (manager + staff demo) |

## Architecture invariants

- **Stack:** Next.js (App Router) + TS + Tailwind + custom `components/ui` · Express + TS
  (Vercel serverless; chat/Socket.IO not built — see ROADMAP) · Supabase Postgres/Storage · Stripe test mode ·
  OpenAI API (intent extraction only, `gpt-6-luna`; `LLM_PROVIDER=mock` for dev/CI).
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
  Model is `gpt-6-luna`; provider must send `max_completion_tokens` and omit
  fixed `temperature` for modern families (gpt-5+/gpt-6/o-series).
- **Single-vendor rule:** no seller role, storefront seller links, shop pages
  or seller portal. Staff/manager/admin are internal RigBd accounts; Staff =
  fulfilment queue, Manager = + catalog/merch/orders, Admin = + team & roles.
  Product copy says "Sold and shipped by RigBd"; delivery is zone-based — Inside
  Dhaka ৳80, Outside Dhaka ৳130 (no free threshold). Payments: Cash on Delivery
  (paid when delivered) or online Stripe card (Pay now retries an unpaid order;
  cancelling cancels the open PaymentIntent / refunds a paid Stripe order).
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

## Design system (frontend) — "solder mask & silkscreen" v2

- Tokens in `apps/web/app/globals.css`: light = cool silkscreen (`--background
  #f2f4f1`, ink `#0b1f18`, surface `#ffffff`, copper `--primary #a65a0b`, sale
  `#b52214`); dark = solder-mask (`--background #071a13`, card `#0c251c`, copper
  `#eeb24c`); board bands stay deep green (`--board #0c3b2c` light / `#123f30`
  dark, `--board-fg`, `--board-muted`, `--board-line`); chrome header tokens
  `--chrome-deep`, `--chrome`, `--chrome-fg`, `--chrome-muted`, `--chrome-accent`,
  `--chrome-line`. Utilities: `.container-page` (max 80rem), `.font-display`,
  `.price`, `.plate`, `.bg-blueprint`, `.tag` (Rajdhani labels, sentence case),
  `.tabular`, `.field`, `.pdp-anchor`, `.story-bar`, `.board-in`, `.on-chrome`
  (gold focus rings on dark chrome). Reuse semantic Tailwind colors
  (`bg-surface-1|2|3`, `bg-board`, `text-primary-ink`, `bg-sale-soft`,
  `text-success`...).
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
  `components/site-footer.tsx` (deep chrome band: trust strip, grouped category
  links, Build Advisor card, utility row). Storefront chrome is hidden on `/admin`
  via `components/site-chrome-visibility.tsx`.
- Header: `components/site-header.tsx` (RSC data loader) → `components/header/header-shell.tsx`
  (client) with mega menu (`lib/catalog.ts` groups/icons/copy), `SearchBox`
  (scoped suggestions `/api/v1/search/suggest`), account menu, cart badge
  (`lib/cart-events.ts` custom event) and `MobileMenu` / `SearchOverlay` native
  dialogs (`lib/use-modal-dialog.ts`).
- Shared primitives: `components/ui/{button,badge,price,rating-stars,section-header,scroll-rail}.tsx`,
  `components/product-card.tsx`, `components/product-image.tsx`. Cards/tiles use
  `--radius-card`/`--radius-control`/`--radius-chip`.
- 3D/interaction: home hero board (`components/home/hero-board-stage.tsx` +
  `board-scene.tsx` + `board-poster.tsx`), PDP Spec Bench for GPU/monitor
  (`components/pdp/bench/*`, pure model in `lib/pdp/bench-model.ts`) — all use
  `three` + `@react-three/fiber` (`frameloop="demand"`, lazy dynamic import,
  desktop-only gate, SVG poster fallback, no drei). Never claim to render the
  exact product: label scenes as schematics built from listed specs.
- PDP content: `app/products/[slug]/page.tsx` with `components/pdp/*`
  (`gallery-stage`, `sub-nav`, `mobile-buy-bar`, `reviews-explorer`,
  `spec-sheet`, `compare-table`, `spec-story`, `recently-viewed`, `bench/*`),
  copy/spec metadata in `lib/pdp/{specs,highlights,bench-model}.ts`.
- Admin: `app/admin/layout.tsx` (server role guard for admin/manager/staff,
  `/login?next=`) + `components/admin/*`; pages are client components using
  `apiClient`. Team & roles at `app/admin/users` (admin only); fulfilment queue
  at `app/admin/orders` (staff/manager/admin) which redirects staff from
  `/admin`; `/admin/sellers` and `/seller/*` redirect to the new destinations.
  Banners and offers types/status helpers in `lib/admin-types.ts`; dates use
  Dhaka time helpers in `lib/offers.ts`.
- Theme: `components/theme-toggle.tsx` (useSyncExternalStore + MutationObserver;
  `tone="chrome"` in header), inline init script in layout head sets `.dark` from
  `localStorage(rigbd-theme)` or system preference before paint, theme-color light
  `#f2f4f1` / dark `#071a13`. Use tokens only.
- Images: always `components/product-image.tsx` (next/image, explicit
  width/height, branded fallback on 403/404; `compact` for small thumbs).
  Wrappers must be `relative` + fixed aspect/size. Reference-image hotlinks can
  403 (placeholder shows). Never copy retailer photos.
- Forms: inputs inside `<form onSubmit>` (Enter submits); labels/aria; async
  results in `aria-live`. `app/not-found.tsx`, `app/icon.svg` branded.
  `components/ui/button.tsx` variants are the only button styles.

## Deployment (live)

- **Storefront:** https://rigbd-web.vercel.app/ (Vercel project `rigbd-web`, root
  `apps/web`, framework nextjs), env `API_INTERNAL_URL=https://rigbd-api-atikurrahaman0304gmailcoms-projects.vercel.app`.
- **API:** Vercel project `rigbd-api` (root `apps/api`, region `sin1`, framework
  null, `apps/api/vercel.json` builds `@rigbd/shared` then rewrites `/*` →
  `api/index.ts`; `public/` placeholder satisfies the static output dir check).
  Env lives in Vercel project settings (same keys as `.env.local`). Stripe
  webhook endpoint registered at `https://rigbd-api-atikurrahaman0304gmailcoms-projects.vercel.app/api/v1/payments/webhook/stripe`.
- **Branches:** both Vercel projects use GitHub branch `production` as the
  production branch (`link.productionBranch` updated via `PATCH /v9/projects/:id/branch`
  with `{"branch":"production"}`). Pushes to `production` trigger production
  deploys; keep `main` in sync (`git push origin production:main`; if main
  rejects because the `typecheck-build` check is still running, retry shortly).
- **CLI:** run `vercel --prod --yes` from the repo root with root `.vercel` linked
  to the target project (`vercel link --yes --project rigbd-web|rigbd-api
  --scope atikurrahaman0304gmailcoms-projects`).
- **DB options (`apps/api/src/db.ts`):** `max: 1`, `prepare:false` and
  `ssl:"require"` (non-localhost). `serializeSql()` queues all top-level queries
  and transactions per process because Supavisor's transaction pooler (port 6543)
  hangs when postgres.js pipelines 4+ statements on one connection. Never remove
  the serial queue while on the transaction pooler. Local API concurrency test:
  12 concurrent requests ~1.6s.

## Conventions

- TypeScript strict everywhere; shared schemas in `@rigbd/shared`; no `any`
  without a comment explaining why.
- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`,
  `test:`). Small PRs; update `docs/PROMPTS.md` in any PR that used AI help.
- UI: custom primitives in `components/ui/*` (button, badge, price, rating-stars,
  section-header, scroll-rail, toaster) — no runtime UI kit; lucide icons only (no emoji
  in UI); mobile-first responsive. Run `check_ui.mjs` (0 issues / 0px overflow /
  visible focus) before calling a page done.
- Toasts: **Sonner** is mounted once in `app/layout.tsx` via
  `components/ui/toaster.tsx` (unstyled + token classNames: success `--success`,
  error `--destructive`, warning `--warning`, info primary; theme follows `.dark`).
  Use `toast.success/error/warning(...)` from `sonner`; for in-app actions use
  `useRouter().push` inside `action.onClick` (never `window.location.href`).
- Catalog filters: `GET /api/v1/catalog/facets` + spec filters (`spec.<key>=v1,v2`,
  comma `brand`) come from `apps/api/src/catalog-facets.ts` (allow-listed facet
  defs, disjunctive counts). The catalog page renders server-side and passes
  clean query params to client `CatalogFilterPanel` / `CatalogMobileFilters` /
  `CatalogSortSelect` (`components/catalog/catalog-filters.tsx`); build every
  catalog URL with `catalogHref` from `lib/catalog-filters.ts` (page resets by
  default, `clearSpecs` when changing department).
- Auth: `GET /api/v1/auth/session` → `{user|null}` always 200 (use for UI state);
  `/auth/me` is the 401-returning strict check. Client helper `getSession()` in
  `lib/api.ts`. Don't gate action buttons on the initial session probe — let the
  API return 401 and show the sign-in prompt (advisors/builders do this).
- Builder engine: `apps/api/src/builds/rigcheck.ts` exposes `checkBuildDetailed`
  (C1–C12 with pass/fail/pending/info + wattage/PSU), `candidateCompatibility`
  (chooser annotations vs. current selection), `describePart`, `validateBuild`
  (compat wrapper). `/builds/parts` filters with a safe per-category spec
  allowlist (`PART_FILTER_FIELDS` in routes.ts) and annotates in memory.
  `/builds/manual` re-validates and stores `source='manual'` without an
  `ai_runs` row. Model/prompt attribution for AI builds comes from an owned
  `extractId` (never client-supplied model fields).
- AI provider: `apps/api/src/ai/provider.ts` uses prompt v2, strict
  `json_schema` with `json_object` fallback, 25 s timeout, token usage; extract
  route enforces 10/10 min + 60/day per user via `ai_runs.user_id`. Eval:
  `pnpm --filter @rigbd/api eval:ai` (real provider) writes `docs/ai-evaluation.md`
  and gates on ≥90% budget + 100% schema; mock gate runs in `pnpm test`.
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
5. Keep `docs/PROMPTS.md` current (refined prompts only, see workflow below).

## Prompt workflow (refine → execute → log the prompt)

When the user gives a rough prompt: (1) silently refine it into a precise prompt
(goal, context, constraints, output, verification), (2) execute the refined
version, (3) log only that refined prompt (one `Prompt` column) plus the outcome
in `docs/PROMPTS.md`. Keep only core project-related prompts; no meta/workflow
rows. The separate **Enhanced prompt library** section of `docs/PROMPTS.md` is
the owner's explicit GED 1005 deliverable of short asks rewritten as
expert-level reusable prompts — update it when the owner supplies new ones.

## Context economy (max caching)

- This file + blueprint section numbers are the stable cache. Read only the
  blueprint section for your phase (§4 AI/RigCheck, §5 catalog, §8 data model,
  §9 API, §11 roadmap, §14 decisions).
- Prefer summary MDs over JSON; filter JSON in code (`summary_pool.py`,
  `list_missing.py`) instead of pasting dumps into context.
- Reuse existing scripts/modules before writing new ones
  (`scripts/research/`, `packages/shared`, `components/ui/`).
