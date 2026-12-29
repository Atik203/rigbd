# Contributing to RigBd

Thanks for helping improve RigBd — a single-vendor tech shop and compatibility-verified PC builder. This project is both a course deliverable (GED 1005, UIU) and a portfolio piece, so clean history, honest documentation and real verification matter.

Please read [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) before participating. For security issues, follow [`SECURITY.md`](SECURITY.md) instead of opening a public issue.

## Setup

Prerequisites: Node 24+, pnpm 12+, Git, and — only if you touch the database or seed scripts — the Supabase CLI linked to a hosted project. Docker is **not** required.

```bash
git clone https://github.com/Atik203/rigbd.git
cd rigbd
pnpm install
cp .env.example .env.local   # fill in keys; never commit .env.local
pnpm dev:api                 # terminal 1 — http://localhost:4000/api/v1/health
pnpm dev:web                 # terminal 2 — http://localhost:3000
```

Frontend or docs-only changes work with the default offline providers (`LLM_PROVIDER=mock`, `PAYMENT_PROVIDER=mock`). If you add or change a migration, run:

```bash
supabase link --project-ref <ref>
supabase db push --remote --password "$DB_PASSWORD" --yes
```

## Workflow

1. Branch from the latest `main`: `feat/<short-name>`, `fix/<short-name>`, `docs/<topic>`, `chore/<topic>`.
2. Keep changes small and focused — one concern per PR.
3. Use Conventional Commits, optionally scoped: `feat(web): …`, `fix(api): …`, `docs: …`, `test: …`, `chore(ci): …`.
4. Open a PR using the template and describe how you verified it (commands, endpoints, UI screenshots at 375 px and 1280 px where relevant).
5. If you used AI assistance, log the prompt in [`docs/PROMPTS.md`](docs/PROMPTS.md) in the same PR (see the expert-refine workflow and enhanced prompt library in that file).
6. `production` is the Vercel deploy branch and is kept in sync with `main` by maintainers. Unless you are the maintainer cutting a release, target `main`.

## Before opening a PR

```bash
pnpm typecheck   # shared + api + web
pnpm lint        # ESLint (apps/web)
pnpm test        # Vitest — 50 tests (RigCheck/builder, catalog facets, OAuth, API errors, mock eval gate)
pnpm build       # production build of shared → api → web
```

All four must pass locally — CI runs the same commands on every push and pull request (`.github/workflows/ci.yml`); CodeQL (`security-extended`) runs in `.github/workflows/codeql.yml`.

## Code rules

- TypeScript strict; validate all request input with Zod (`@rigbd/shared` for schemas shared between API and web).
- API responses use the `{ ok, data | error }` envelope with typed error codes.
- Database changes are SQL migrations in `supabase/migrations/` — never edit the hosted database by hand. Apply the migration to the linked project before merging and note any rollback steps in the PR.
- Keep the pooler-safe DB wrapper (`max: 1` + `serializeSql()` in `apps/api/src/db.ts`) unless you have verified a different connection mode.
- UI changes should reuse the existing tokens/primitives, work at 375 px and 1280 px, keep keyboard focus visible, and respect `prefers-reduced-motion`.
- Never commit secrets (`.env.local`, keys, passwords) or scraped third-party copy/images. See [`SECURITY.md`](SECURITY.md) and the data policy in [`docs/PROJECT_BLUEPRINT.md`](docs/PROJECT_BLUEPRINT.md). Seed scripts (`seed`, `seed:team`) only run with `ALLOW_DEMO_SEED=true`; never weaken the CSP, security headers or `next/image` host allowlist in a PR.
- Seed spec values must be verifiable; flag unknowns instead of guessing.
- If your change affects commands, flows, env vars or architecture, update `README.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md` and — when status or completion percentages change — `docs/PROJECT_BLUEPRINT.md` / `ROADMAP.md` in the same PR. Keep `docs/PROMPTS.md` current whenever AI assistance was used.

## Research data

`research/` holds the collection/curation pipeline and summaries; raw dumps under `research/raw/` are gitignored except the published seed catalog. Do not add scraped marketing text or unlicensed images to the repo.
