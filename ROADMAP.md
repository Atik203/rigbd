# RigBd — Roadmap & Status

> **Updated:** 30 Dec 2026 · **Scope:** single-vendor tech store and custom PC builder for Bangladesh.
> Companion docs: [Blueprint](docs/PROJECT_BLUEPRINT.md) · [Architecture](docs/ARCHITECTURE.md) · [AI evaluation](docs/ai-evaluation.md) · [Prompts](docs/PROMPTS.md)

**Legend:** ✅ done & verified · 🟡 partial / usable with gaps · ⛔ not built · 🔁 superseded
**Priorities:** P0 before launch/complete · P1 next · P2 later · **Effort:** S ≤ 1 day · M 2–4 days · L 1–2 weeks

## 1. Status at a glance

RigBd is live at **https://rigbd-web.vercel.app/** (API: `rigbd-api.vercel.app`). The store ships a
1,655-SKU catalog, Google OAuth and password accounts, two PC builders sharing one deterministic
compatibility engine, Cash on Delivery + Stripe checkout, PDF invoices, a single-vendor team and
fulfilment console, technical SEO, and a two-layer caching setup.

**Overall completion: ~86%** of the blueprint (weighted by core scope). The plain average of the
scorecard below is ~78% — messaging and image licensing are deliberately deferred and pull it down.

| Area | Status | What is live | Main gap |
|---|---|---|---|
| Identity & accounts | ✅ 86% | Password auth (bcrypt + httpOnly JWT), **Google OAuth 2.0** (100%, real sign-in linked), profile & addresses, DB-checked roles, DB-checked `is_active` | Password reset/change, account-center UI, login rate limits |
| Catalog & storefront UI | ✅ 95% | Redesign v2 ("solder-mask & silkscreen"), header + mega menu + search suggestions, 3D hero, **catalog v3 category-aware facets**, PDP + Spec Bench, **verified-purchase reviews** (one per user/product), Sonner toasts | `ILIKE` search; some categories have light specs; hotlinked images; review moderation |
| SEO & metadata | ✅ 96% | `robots.txt`, **prerendered hourly-ISR `sitemap.xml`** (1,679 URLs via lightweight index), canonical/OG/Twitter, JSON-LD (Organization, WebSite, Product, BreadcrumbList), `noindex` on private pages | Search Console submission; trust/policy pages |
| Cart | ✅ 96% | Server cart, qty/stock caps, live badge, zones (৳80 / ৳130), add-all-to-cart from both builders | Remove has no undo; out-of-stock edge cases |
| Checkout & payments | ✅ 95% | Checkout v2, saved/new address, **Cash on Delivery**, Stripe PaymentIntent + signed webhook (succeeded / **payment_failed / charge.refunded** + **event-id dedupe** + explicit Stripe timeouts), **checkout idempotency (`Idempotency-Key`)**, instant reconcile, Pay-now retry **including failed orders**, fail-closed provider, **partial/full refunds with a refund ledger** | Receipt email, packing slip |
| Orders & fulfilment | ✅ 94% | Orders list + detail v2, step timeline, **dated order history events** (customer + internal notes), tracking, COD details, **PDF invoice**, **returns/RMA queue** (request → approve/reject → receive → refund), **staff partial refunds + refund ledger**, staff queue (`placed → … → delivered`, restock on cancel, COD auto-paid), **single-query order hydration (N+1 removed)** | Pagination/search, admin order-detail UI, packing slip, receipt email |
| Roles & team | 🟡 68% | `customer / staff / manager / admin`, admin-only `/admin/users` (create, role, reset password, deactivate), self-demotion/last-admin guards | Audit log, shared permissions map, self-service password reset |
| Admin console | 🟡 74% | Dashboard, banners CRUD, offers, product moderation, orders, **returns & refunds queue**, team & roles | Categories/spec CRUD, review moderation, product edit + uploads, support inbox, AI runs, analytics, settings |
| Build Advisor (AI) | ✅ 92% | Prompt v2, strict `json_schema` + Zod, rate limits (10/10 min · 60/day), token/latency telemetry, image-rich swaps, manual-builder handoff | Learned ranker / streaming (post-course) |
| Manual PC Builder | ✅ 93% | `/pc-builder`: 8 slots + **up to 4 RAM kits and 4 storage drives**, server-annotated chooser, compatible-only default, live C1–C12 RigCheck (all kits typed, M.2/SATA slots counted), wattage/PSU, budget, drafts surviving login, save/share/remix, My builds, add-all, PDP pin | Optional peripheral slots (monitor, keyboard…) |
| AI evaluation & guardrails | ✅ 88% | 30 scenarios on `gpt-6-luna`: budget/use/brand/clarify/BN/schema 100%, p50 1,548 ms / p95 3,110 ms, avg 2,055 tokens; mock gate in CI; rate limits + timeout | Cost-per-scenario table, per-model comparison, human-labelled brand set |
| Messaging / realtime | ⛔ 5% | Tables exist unused (`conversations`, `messages`, `message_reads`) | No API/UI/transport (serverless host cannot hold Socket.IO) |
| Testing & CI | 🟡 65% | CI: typecheck → lint → **63 unit tests** (Vitest 5.1.2) → build; **CodeQL** `security-extended` workflow; local API suite 39 checks + Wave 2A API flow (31 checks), Playwright E2E (builder 46, catalog 37, auth/toasts, SEO), production checks | API integration + Playwright not yet committed in CI; no eval artifact job |
| Docs & deliverables | 🟡 72% | README, blueprint, **architecture**, roadmap, AI evaluation, prompt log + enhanced library, **demo script**, **data sources**, screenshots | Slide deck, demo video, portfolio evidence pack, backup script/runbook |
| Images & licensing | 🟡 20% | Branded fallback on 403/404 | 1,610 products hotlink external images, 0 in Supabase Storage, 45 missing |
| Deployment, caching & ops | ✅ 92% | `production`-only Vercel deploys (previews disabled), **nonce CSP + security headers**, **API request ids + sanitized 5xx**, Next Data Cache + CDN cache headers, sitemap ISR, CI + **CodeQL**, **protected `production`**, 0 Dependabot alerts, secret scanning/push protection | Web functions still on `iad1`; no Sentry/analytics/uptime; cache tags & single home payload; rotate Vercel env secrets after the 26–28 Dec incident |

**Verified on 30 Dec 2026**

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (**63/63**), `pnpm build` pass; CI green on `production` and `main`; CodeQL workflow added (JS/TS `security-extended`); `production` branch protected (required `typecheck-build`, no force-push/deletion, enforced for admins); 0 open Dependabot alerts; GitHub community health 100%.
- **Wave 2A verified locally:** API flow 31/31 (COD + online idempotent checkout replay, placed/fulfilment/COD-paid events, return request → approve → receive → refund, partial refund to full refund, over-refund 409, internal note hidden from customers, failed online order retry via `/pay`, stock restored on cleanup); browser flow on 1280 px + 375 px (customer return request → staff queue approve/receive/refund → refunded order view) with 0 console/CSP issues. Migration `20261230200000_order_events_refunds_returns.sql` applied to hosted DB.
- **Wave 1 local browser check:** 8 pages × 1280 px / 375 px load with zero CSP violations and zero horizontal overflow; every server-rendered script has a nonce; theme toggle works; Stripe Payment Element renders on an unpaid order under the policy; `seed` / `seed:team` exit without `ALLOW_DEMO_SEED=true`; review POST returns 403 `PURCHASE_REQUIRED` for a non-buyer; API responses carry `x-request-id`.
- Production checks: **SEO 27/27**, **security 15/15**, **cache 19/19** plus CSP/security headers on `rigbd-web` — `/sitemap.xml` is served `PRERENDER` → `HIT` with 1,679 URLs; API sitemap index 1,655 rows `x-vercel-cache: HIT`; old published passwords return 401 and rotated credentials sign in with the rotated JWT secret.
- Earlier verified: real `gpt-6-luna` eval 30/30; API suite 39/39; Playwright E2E 46/46 (builder), 37 (catalog), auth/toasts; Stripe test PaymentIntent, refund/cancel, COD inside/outside Dhaka, invoice PDF.

## 2. Shipped

| Date | Milestone |
|---|---|
| 22 Dec | Monorepo, Supabase schema, seed pipeline (1,660 published → **1,655 active** across 20 departments), auth, catalog, cart, Stripe checkout, orders, Build Advisor v1, CI, Vercel production branch |
| 23 Dec | Cash on Delivery + Dhaka zones (৳80/৳130), checkout/orders v2, PDF invoice, Pay-now retry, Stripe hardening (fail-closed, signed webhook checks, real refund/cancel), single-vendor roles, `/admin/users` + fulfilment queue, Build Advisor v2 + Manual PC Builder, storefront redesign v2 + 3D hero + Spec Bench, admin console, catalog v3 facets, Sonner toasts, Google OAuth |
| 23 Dec | Public-repo launch: README/banner/screenshots/community files, `robots.txt` + `sitemap.xml`, metadata/JSON-LD/OG images, demo password + JWT rotation, env-only seeds, legacy staff deactivated, secret scanning + push protection, Vitest 5.1.2 |
| 25 Dec | Vercel preview deployments disabled; Next Data Cache + public CDN `Cache-Control`; sitemap switched from dynamic (18 calls/request) to static ISR backed by one `GET /products/sitemap` call; docs overhaul (architecture, demo script, data sources, rewritten README/ROADMAP/blueprint/AGENTS) |
| 30 Dec | **Wave 1 hardening:** per-request nonce CSP + security headers, restricted `next/image` hosts, API request ids + sanitized 5xx, verified-purchase reviews + unique index, `ALLOW_DEMO_SEED` guard, CodeQL workflow, protected `production`. Unauthorized commits/deployments (26–28 Dec) removed and clean history restored |
| 30 Dec | **PC Builder multi-RAM/storage:** Memory and Storage slots accept up to 4 parts each with additional-kit/drive cards, `build_items.position` migration, slot-aware RigCheck C2/C9 (all kits match, NVMe vs M.2 slots, SATA drives vs ports), keyed `?parts=` share URLs; JWT secrets rotated |
| 30 Dec | **Wave 2A commerce completion:** checkout idempotency (`Idempotency-Key`), failed/pending payment states + retry, `order_events` dated history + internal notes, single-query order hydration (N+1 removed), returns/RMA workflow + `/admin/returns` queue, refund ledger + staff partial refunds, Stripe webhook `payment_failed` / `charge.refunded` + event-id dedupe + timeouts; product photos bypass the exhausted Vercel image-optimizer quota |

## 3. Remaining work

### 3.1 Next — commerce completion (Sprint 2)

**Commerce core is done:** returns/RMA (`return_requests` + `/admin/returns`), staff partial refunds + refund ledger (`refunds`), dated `order_events`, single-query order hydration, checkout `Idempotency-Key` replay, failed/pending payment presentation and retry, webhook `payment_intent.payment_failed` / `charge.refunded` + `webhook_events` dedupe + Stripe timeouts all shipped on 30 Dec (Wave 2A).

| Item | Detail | Priority · Effort |
|---|---|---|
| Orders list & admin polish | Pagination or “load more” beyond 50, search by order number, **admin order-detail UI** (the `/admin/orders/:id`, `/notes` and `/refunds` APIs exist; the staff screen is pending), packing slip, receipt email | P1 · M |
| Invoice polish | Embedded Unicode/Bangla font, automated PDF content test | P2 · S |

### 3.2 Next — operations & security depth (Sprint 3)

| Item | Detail | Priority · Effort |
|---|---|---|
| Audit log | `audit_logs` table + helper writing actor/action/entity/before/after for every team/admin mutation | P0 · M |
| Permissions layer | Shared `permissions.ts` + `requirePermission`, `/auth/session` returns permissions, page-level guards for console sections | P0 · M |
| Auth hardening | Login/register/password-reset rate limits, forgot/reset password flow, staff change-password | P0 · M |
| Products workspace | Edit name/brand/description/price/stock/specs from `spec_schema`, publish/unpublish, bulk price/stock, image uploads to Supabase Storage | P1 · L |
| Catalog admin | Categories & spec-template CRUD, ordering; reviews moderation; support inbox; AI runs dashboard; settings | P1–P2 · M–L |
| Account center | Overview, profile, security, address book, wishlist; trust pages (`/about`, `/contact`, `/shipping-returns`, `/warranty`, `/privacy`, `/terms`) | P1 · M |
| Search & states | Result heading and `noindex` for query pages or dedicated `/search`; app error/loading boundaries; 404 with search | P1 · S–M |

### 3.3 Next — QA, docs & submission (Sprint 4)

| Item | Detail | Priority · Effort |
|---|---|---|
| CI depth | Commit Vitest + Supertest API integration (auth matrix, cart/checkout/webhook idempotency, builds) and a Playwright smoke job; archive eval report | P0 · M |
| Submission pack | 3-minute demo video, slide deck, portfolio evidence pack (prompt/model matrix, eval report, injection probes, latency/cost, clean-clone proof) | P0 · M |
| Backup & runbook | `scripts/backup.ts` (schema + key tables), restore runbook, documented Supabase backups/PITR | P1 · S |
| Caching follow-ups | Collapse the 8 home calls into one cached home payload; cache tags / invalidation on admin writes; paginate admin lists | P1 · M |
| Observability | Structured request logs with request ids, Sentry (or equivalent), Web Analytics, uptime checks; move web functions to `sin1` | P1 · M |
| Launch tasks | Submit sitemap in Google Search Console (`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`), GitHub social preview, rotate Vercel API env secrets exposed during the 26–28 Dec incident (`DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `OPENAI_API_KEY`) | P1 · S |
| Quality gates | axe accessibility + Lighthouse budgets in CI, public-endpoint rate limiting (AI + Wave 2A return/refund/notes routes only today) | P2 · M |

### 3.4 Later — growth & scale (Sprint 5)

- **Messaging / support inbox:** polling or SSE feed, or move the API to a long-lived host for WebSockets.
- **Merchandising & conversion:** price history + drop alerts, compare tray, wishlist, verified-purchase reviews and Q&A, community build gallery.
- **Local differentiation:** Bangla voice Build Advisor, 3D “will my GPU fit?” configurator, corporate/bulk quote flow, RMA tracking.
- **Platform & scale:** licensed image migration to Supabase Storage, stock reservation/inventory ledger, low-stock alerts, refresh-token rotation, 2FA for admins, sessions list, staging plan to move off `max: 1` DB queue if traffic grows.
- **Post-course ML (gated, only with an eval artefact):** RAG “why this part?” over verified specs/reviews, learned builder ranker trained on swaps/checkout outcomes, bounded support agent with typed tools and human approval.

## 4. Sprint overview

| Sprint | Theme | Status | Exit criteria |
|---|---|---|---|
| **0 — Foundation & hotfixes** | Store, payments, single-vendor model, zones + COD, invoice | ✅ Done | Live flows verified locally and in production |
| **1 — Flagship builders** | Manual PC Builder + Build Advisor v2 + eval v2 | ✅ Done | API 39/39, Playwright 46/46, eval 30/30 |
| **2 — Commerce completion** | Returns/RMA, partial refunds, order events, idempotency, failed/pending states, webhook completion, N+1 fix | ✅ Done (30 Dec) | Paid/pending/failed always clear; returns and partial refunds consistent across customer and staff flows |
| **3 — Ops & security depth** | Audit log, permissions map, password reset/rate limits, product edit + uploads, categories, moderation, webhook events | 🔜 Next | Every mutation audited; manager can edit a product with specs and an image; password reset works |
| **4 — Trust, QA & submission** | CI integration/E2E, trust pages, account center, observability, docs pack, video/slides, Search Console | 🟡 Partial (SEO, docs, caching, Wave 1 security hardening, CodeQL done) | CI runs integration + E2E; zero broken links on audited flows; submission pack complete |
| **5 — Growth** | Messaging, price history, wishlist/compare, community builds, analytics, image licensing | 🔜 Later | Engagement surfaces live; licensing risk closed |

## 5. Watch items

- **Vercel Hobby budget:** `rigbd-api` reached ~57k of 100k monthly function invocations before caching. Next Data Cache, CDN headers and static sitemap remove the biggest multipliers; re-check usage after a full cycle. Hobby observability only exposes the last 30 minutes and its 30-day usage API is Pro-only.
- **Deploy cost:** keep `previewDeploymentsDisabled: true`; if previews are ever re-enabled, expect build/deployment churn. Web and API build in parallel — after adding an API endpoint used by `sitemap.ts`, deploy the API first or redeploy web.
- **Database throughput:** Supavisor pooler requires `max: 1` + `serializeSql()`; acceptable now, revisit if traffic grows.
- **Image licensing:** hotlinked reference images can fail (403) and are not licensed for redistribution — migrate to Supabase Storage before any public commercial launch.
- **AI drift:** provider parameter changes (e.g. `max_completion_tokens`, temperature) are isolated in `ai/provider.ts`; rerun `eval:ai` after model or prompt changes.
- **Secrets after the 26–28 Dec incident:** unauthorized commits ran build scripts (`node init`, obfuscated `postcss.config.mjs`) in Vercel builds during 26–28 Dec. The commits, Dependabot PR #15 and 14 Vercel deployments were removed and clean `e7a44b2` was redeployed; rotate the Vercel API env values listed in §3.3 (and `gh auth`/SSH keys if the pushing machine is shared). Never commit `.env*`; keep `production` protected with `enforce_admins`.

## 6. Definition of done

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (63+), `pnpm build` pass; CSP/security headers verified with zero browser violations.
- UI verified at 375 px and 1280 px (no overflow, visible focus); light and dark themes where relevant.
- API changes: Zod validation, role/ownership guards, typed error codes; update the API table in README when routes change.
- Database changes: a SQL migration in `supabase/migrations/`, applied to the hosted project, with rollback notes.
- Docs updated in the same change: `CHANGELOG.md`, `docs/PROMPTS.md` when AI was used, status/icons and scorecard when completion changes, README when commands/flows change.
- Small conventional commits on a branch; PR to `production`, merge when `typecheck-build` + CodeQL are green; fast-forward `main` and push `production:main`; wait for Vercel Ready; run production smoke (SEO 27/27, security 15/15, cache 19/19, CSP/headers as applicable).

## 7. Documentation

| Document | Purpose |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | As-built components, flows, caching, security, failure modes, key decisions |
| [docs/PROJECT_BLUEPRINT.md](docs/PROJECT_BLUEPRINT.md) | Product scope, requirements, GED 1005 rubric mapping, scorecard |
| [docs/PROMPTS.md](docs/PROMPTS.md) | Prompt log, expert-refine workflow, enhanced prompt library, shipped product prompts |
| [docs/ai-evaluation.md](docs/ai-evaluation.md) | 30-scenario intent-extraction evaluation |
| [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) · [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) | 3-minute live demo; catalog provenance and data policy |
| [README.md](README.md) · [CHANGELOG.md](CHANGELOG.md) · [AGENTS.md](AGENTS.md) | Setup/API/roles overview; release history; agent and contributor rules |
