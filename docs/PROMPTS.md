# Prompts Log — RigBd

Ged 1005 deliverable: every AI prompt used during development is logged here
(append a row per PR/session that uses AI assistance). Product-side prompts
(the OpenAI intent-extraction prompt shipped in the app) are versioned in
code under `apps/api/src/ai/prompts/` and summarized in the Product section.

## How prompts are logged (expert-refine workflow)

When the user gives a rough prompt, the agent must:

1. **Refine it as an expert prompt engineer** — restate it with clear goal,
   context, constraints, output format, and verification steps.
2. **Execute the refined prompt** (not the rough wording literally).
3. **Log both**: the user's original prompt (summarized) and the refined
   expert prompt, plus action taken and verification, in the table below.
   Never log secrets, personal data, or credentials.

### Log (expert-refined format)

| Date | User prompt (original, summarized) | Refined expert prompt | Action taken | Verification |
|---|---|---|---|---|
| 2026-12-22 | Move prompt.md to docs; fix my prompts as expert then put there; create AGENTS.md + other repo files; license must not name sites like StarTech | Move `PROMPTS.md` → `docs/PROMPTS.md`; adopt expert-refine-then-log workflow for every future user prompt; add cache-efficient `AGENTS.md` and modern repo files (CONTRIBUTING, LICENSE, CHANGELOG, SECURITY, CODE_OF_CONDUCT, PR/issue templates, editorconfig/gitattributes); LICENSE contains no third-party site names | Moved log to `docs/`; added this workflow + this row; created all listed files; updated README/blueprint path references | `git status` clean after commit; CI re-run green |

## Development prompts (AI-assisted building)

| Date | Prompt / task summary | Purpose | Outcome / verification |
|---|---|---|---|
| 2026-12-22 | Read GED 1005 guidelines PDF + syllabus; synthesize project options vs requirements | Project selection (RigBd PC-builder store, later tech-shop scope) | Blueprint in `docs/PROJECT_BLUEPRINT.md`; AI-scope decision: one scoped slice only |
| 2026-12-22 | Verify whether guidelines require AI in product (text search of PDF) | Scope guardrail | 0 mentions of AI/LLM in guidelines; Prompts Log is the only AI deliverable there |
| 2026-12-22 | Research BD tech-shop sites (StarTech, Ryans, Techland, Gadget Nova, Vibe Gaming, EZ Gadgets, Tech Diversity): robots policies + page structure | Data sourcing plan | Polite facts-only collector design; no republished copy/images |
| 2026-12-22 | Pilot + full multi-site listing collection (requests/BS4 + browser DOM), dedupe | Research pool | 2,323 deduped products / 2,389 offers (`research/raw/full_pool.json`) |
| 2026-12-22 | Detail-spec fetch + deterministic mapping + manufacturer web fills for RigCheck fields | Seed catalog quality | 1,660 no-gap published SKUs (`research/raw/seed_catalog_v3.json`); every fill cites its source |
| 2026-12-22 | Phase 0 monorepo scaffold (Next.js/Express/shared, Supabase baseline, CI) | Foundation | This commit; verified by install/typecheck/build/health |
| 2026-12-22 | Phase 1: auth, catalog APIs, seed import (1,660 SKUs), storefront pages | Identity + catalog | Live API/web smoke tests pass; CI green |
| 2026-12-22 | Phase 2: cart/checkout/orders, Stripe PaymentIntents + webhook (mock fallback), seller order flow | Commerce core | Live E2E: checkout → mock pay → seller confirm+tracking → cancel/restock |
| 2026-12-22 | Phase 3: scoped OpenAI intent extraction (mock default), deterministic RigCheck builder, swap/share/add-to-cart; 30-scenario eval | Headline feature | Eval 100% budget/use (mock); RigCheck unit tests 7/7; live E2E pass |
| 2026-12-22 | "continue and check frontend UI design; improve and upgrade more; then deploy with Vercel" + "better footer; remove 'Demo store — prices are illustrative'; treat as production website" | Refined: (1) second design pass under the revised frontend-design guidance — drop the cream/terracotta + eyebrow + numbered-labels look for a subject-grounded "solder mask & silkscreen" identity (PCB green/copper, Hind Siliguri Bangla+Latin, Saira Condensed, Rajdhani numerals, chip mark + Bangla tagline, bill-of-materials hero card from a verified build, board traces); (2) production tone — remove all demo/illustrative copy, build a multi-column footer with service strip, clean seeded descriptions, rename seeded accounts; (3) re-audit in browser (check_ui 375/1280, both themes); (4) deploy API + web to Vercel, register prod Stripe webhook, run production smoke (OpenAI extract, build, cart, Stripe PI → paid) | Redesign committed (`1afaf4c`), copy/footer (`02ce614`); check_ui: every page 0 issues, 0px overflow at 375/1280, visible focus on all controls; Vercel: `rigbd-api` (Ready, sin1, serverless Express via `api/index.ts`, pnpm monorepo root dir fix, `prepare:false` + TLS) and `rigbd-web` (Ready, `API_INTERNAL_URL` rewrite); prod verified: health, categories, login, OpenAI extract (2.6s), build ৳149,445 RTX 3060, cart, Stripe PI, webhook → order paid | CI green on each push; production pages 200 incl. custom 404, no demo copy |
| 2026-12-22 | "added openai key in .env.local, update .env.local with stripe etc via mcp, as expert UI/UX design continue" | Refined: (1) wire runtime env — OpenAI (`LLM_PROVIDER=openai`), Stripe test keys from Stripe CLI config + `stripe listen --print-secret` webhook secret, generated JWT secrets; verify live OpenAI extraction and Stripe PaymentIntent → webhook → paid order; (2) redesign the UI in one distinctive direction (datasheet/workshop: Anton + IBM Plex Sans + JetBrains Mono, warm-paper light / carbon dark tokens, vermilion accent, dot-grid, hard shadows) with a light/dark toggle; (3) fix Build Advisor defects: enforce NVIDIA/GPU brand request, budget-share scoring (no HDD-for-gaming, no junk-price GPU), iGPU filter for office builds; (4) audit every page with browser + Web Interface Guidelines checker | Env written (values hidden); live OpenAI extract 92% confidence, 3.2s; Stripe BDT PI confirmed via test card → `payment_intent.succeeded` → webhook 200 → order paid; 5 junk-price SKUs deactivated (1,655 active), Netac RAM price fixed; builder re-simulated on 11 intents (gaming 150k NVIDIA → i7-14700 + RTX 3060 12GB, ৳149,445; office → iGPU CPU); design system + ThemeToggle + ProductImage fallback + branded 404 + icon + `auth/session`; forms/a11y fixes | `check_ui.mjs` (375/1280): home/catalog/advisor/product/orders/cart/checkout/login/register/seller-apply → 0px overflow, 0 unlabeled controls, visible focus on all app stops (1 no-focus stop = Next dev overlay); typecheck/lint/build/tests pass |

## Product prompts (shipped in the app)

| Version | File | Purpose | Evaluation |
|---|---|---|---|
| v1 (shipped Phase 3) | `apps/api/src/ai/prompts/v1.ts` | OpenAI intent extraction: free-text build request → strict JSON {budget_bdt, primary_use, preferences, confidence, missing_fields}; EN/BN/Banglish, numeral normalization, few-shot examples | 30-scenario eval (`apps/api/evals/scenarios.json`): budget accuracy, use accuracy, preference F1, clarification correctness — see blueprint §4.6; mock provider results in docs/ai-evaluation.md (100% budget/use, 30 scenarios) |

## Rules for this log

- One row per development session/PR that used AI; link the PR/commit.
- Record failures and corrections honestly (prompt changes after bad output).
- Never paste secrets, personal data, or unreleased credentials into prompts.
