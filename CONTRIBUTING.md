# Contributing to RigBd

Thanks for helping build RigBd — a tech shop with a compatibility-verified
PC Build Advisor. This project is both a course deliverable (GED 1005) and a
portfolio piece, so clean history and honest documentation matter.

## Setup

```bash
pnpm install
cp .env.example .env.local   # fill in keys; never commit .env.local
supabase link --project-ref <ref>
supabase db push --remote --password <DB_PASSWORD> --yes
pnpm dev:api   # terminal 1
pnpm dev:web   # terminal 2
```

Prerequisites: Node 24, pnpm 12, Supabase CLI, Git. Docker is **not** required
(the database is hosted Supabase).

## Workflow

1. Branch from `main`: `feat/<short-name>`, `fix/<short-name>`, `docs/<topic>`.
2. Keep changes small and focused; one concern per PR.
3. Use Conventional Commits: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`.
4. Open a PR using the template; describe verification (commands run, screenshots for UI).
5. If you used AI assistance, update `docs/PROMPTS.md` in the same PR
   (see the expert-refine workflow at the top of that file).

## Before opening a PR

```bash
pnpm typecheck
pnpm build
pnpm --filter @rigbd/web lint
```

All three must pass locally — CI runs the same checks on every push.

## Code rules

- TypeScript strict; validate inputs with zod (`@rigbd/shared` for shared schemas).
- API responses use the `{ ok, data | error }` envelope (see `packages/shared`).
- Database changes are migrations in `supabase/migrations/` — never edit the
  remote database by hand. Tested against the linked project before merging.
- Never commit secrets (`.env.local`, keys, passwords) or scraped
  third-party copy/images. See `SECURITY.md` and the blueprint §14 data policy.
- Spec values in seed data must be verifiable; flag unknowns instead of guessing.

## Research data

`research/` holds the collection/curation pipeline and summaries. Raw dumps
under `research/raw/` are gitignored (except the published seed catalog).
Do not add scraped marketing text or images to the repo.
