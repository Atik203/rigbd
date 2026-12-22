# Prompts Log — RigBd

Ged 1005 deliverable: every AI prompt used during development is logged here
(append a row per PR/session that uses AI assistance). Product-side prompts
(the OpenAI intent-extraction prompt shipped in the app) are versioned in
code under `apps/api/src/ai/prompts/` and summarized in the Product section.

## Development prompts (AI-assisted building)

| Date | Prompt / task summary | Purpose | Outcome / verification |
|---|---|---|---|
| 2026-12-22 | Read GED 1005 guidelines PDF + syllabus; synthesize project options vs requirements | Project selection (RigBd PC-builder store, later tech-shop scope) | Blueprint in `docs/PROJECT_BLUEPRINT.md`; AI-scope decision: one scoped slice only |
| 2026-12-22 | Verify whether guidelines require AI in product (text search of PDF) | Scope guardrail | 0 mentions of AI/LLM in guidelines; Prompts Log is the only AI deliverable there |
| 2026-12-22 | Research BD tech-shop sites (StarTech, Ryans, Techland, Gadget Nova, Vibe Gaming, EZ Gadgets, Tech Diversity): robots policies + page structure | Data sourcing plan | Polite facts-only collector design; no republished copy/images |
| 2026-12-22 | Pilot + full multi-site listing collection (requests/BS4 + browser DOM), dedupe | Research pool | 2,323 deduped products / 2,389 offers (`research/raw/full_pool.json`) |
| 2026-12-22 | Detail-spec fetch + deterministic mapping + manufacturer web fills for RigCheck fields | Seed catalog quality | 1,660 no-gap published SKUs (`research/raw/seed_catalog_v3.json`); every fill cites its source |
| 2026-12-22 | Phase 0 monorepo scaffold (Next.js/Express/shared, Supabase baseline, CI) | Foundation | This commit; verified by install/typecheck/build/health |

## Product prompts (shipped in the app)

| Version | File | Purpose | Evaluation |
|---|---|---|---|
| v1 (planned, Phase 3) | `apps/api/src/ai/prompts/v1.ts` | OpenAI intent extraction: free-text build request → strict JSON {budget_bdt, primary_use, preferences, confidence, missing_fields}; EN/BN/Banglish, numeral normalization, few-shot examples | 30-scenario eval (`apps/api/evals/scenarios.json`): budget accuracy, use accuracy, preference F1, clarification correctness — see blueprint §4.6 |

## Rules for this log

- One row per development session/PR that used AI; link the PR/commit.
- Record failures and corrections honestly (prompt changes after bad output).
- Never paste secrets, personal data, or unreleased credentials into prompts.
