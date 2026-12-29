# RigBd — Project Blueprint & Status

> **Live:** <https://rigbd-web.vercel.app/> · **Repo:** <https://github.com/Atik203/rigbd> (public) · **Scorecard:** ~86% (weighted)
> Built for **GED 1005 — AI Literacy and Prompt Engineering** (UIU) and extended as a portfolio project.
> Companion docs: [Architecture](ARCHITECTURE.md) · [Roadmap](../ROADMAP.md) · [Prompts](PROMPTS.md) · [AI evaluation](ai-evaluation.md)

## 1. Product definition

**RigBd** is a single-vendor tech store and custom PC builder for Bangladesh.
Shoppers can browse a curated catalog of 1,655 real products across 20
departments, or build a PC in two ways: describe it in English, Bangla or
Banglish to the **AI Build Advisor**, or pick every part in the **Manual PC
Builder**. Both paths run the same deterministic **RigCheck** engine before
anything reaches the cart.

| Problem | RigBd's answer |
|---|---|
| Part compatibility is hard to verify | RigCheck (C1–C12) checks socket, memory type, clearance, PSU headroom, storage interface, required parts, stock and budget; every chooser candidate is annotated server-side |
| Local buying habits (Cash on Delivery, Dhaka vs outside delivery) | Cash on Delivery or Stripe card, Inside Dhaka ৳80 / Outside Dhaka ৳130, PDF invoice, order tracking |
| Generic marketplaces dilute accountability | Single vendor: RigBd owns inventory, fulfilment and support |
| AI is often a black box | AI does one job — structured intent extraction — with versioned prompts, strict JSON, rate limits, telemetry and a 30-scenario evaluation |

**Non-goals:** multi-vendor marketplace, live chat in this version, tax engine,
ML-based ranking (post-course, evaluation-gated), and real-money payments
(Stripe runs in test mode).

## 2. Users and roles

| Role | Can do | Console |
|---|---|---|
| Guest | Browse catalog and product pages, use both builders, read shared public builds | — |
| `customer` | Everything above + cart, checkout, orders, invoices, saved builds, reviews (API) | Storefront / account |
| `staff` | Fulfilment only: confirm, pack, ship (tracking required), deliver, cancel/restock | `/admin/orders` |
| `manager` | Staff access + dashboard, products (approve/reject, offers), banners, orders | `/admin/*` except team |
| `admin` | Everything + Team & roles (create, change role, reset password, deactivate) | All |

Roles and `is_active` are reloaded from the database on every request, so
changes take effect immediately. Legacy `seller` accounts were mapped to
`staff`; there is no external seller role.

## 3. Requirements and current status

| Area | Requirement | Status | Notes |
|---|---|---|---|
| Accounts | Register/login, Google OAuth, profile, addresses, session | ✅ | Real Google sign-in linked in production; password reset/change and login rate limits pending |
| Catalog | 20 departments, 1,655 SKUs, search, category-aware facets, sort, suggestions | ✅ | URL-driven facet sidebar + mobile drawer; search is `ILIKE` |
| Product pages | Gallery, offer pricing, grouped specs, Stylised Spec Bench (GPU/monitor), verified-purchase reviews (one per user/product), compare, related | ✅ | Review moderation pending |
| Cart | Server cart, quantity/stock caps, live badge, delivery zone | ✅ | Remove has no undo |
| Checkout & payments | Checkout v2, saved/new address, zone fee, COD or Stripe card, signed webhook (succeeded / **failed / refunded** + event-id dedupe), reconcile, Pay-now (incl. failed orders), **`Idempotency-Key` replay**, full/partial refunds + ledger | ✅ | Receipt email, packing slip |
| Orders | List + detail v2, step timeline, **dated events + internal notes**, tracking, COD summary, cancel, buy again, PDF invoice, **returns/RMA**, single-query hydration (N+1 removed) | ✅ | Pagination/search, admin order-detail UI, packing slip, receipt email |
| Fulfilment & team | Staff queue with valid transitions + restock; **returns & refunds queue**; admin team management; role-filtered console | ✅ / 🟡 | Audit log and shared permissions map pending |
| Admin console | Dashboard, banners CRUD, offers, product moderation, orders, **returns & refunds**, team | 🟡 | Categories/spec CRUD, product edit + image upload, support inbox, AI runs, analytics pending |
| Build Advisor | Free-text EN/BN/Banglish → intent → confirm → deterministic build → RigCheck → swaps → cart | ✅ | Prompt v2, strict `json_schema`, rate limits, token telemetry, manual handoff |
| Manual PC Builder | 8 slots + up to 4 RAM kits and 4 storage drives, server-annotated chooser, compatible-only default, live RigCheck, wattage/PSU, drafts, save/share/remix, My builds, add-all | ✅ | Optional peripheral slots not included |
| SEO | `robots.txt`, `sitemap.xml` (1,679 URLs), canonical/OG/Twitter, JSON-LD, noindex private pages | ✅ | Sitemap is static hourly ISR via a lightweight product index; Search Console submission pending |
| Performance & cost | Next Data Cache, Vercel CDN cache headers, static sitemap | ✅ | Collapse home's 8 calls into one cached payload; admin/order N+1 queries |
| Messaging | Buyer ↔ support inbox, realtime updates | ⛔ | Tables exist unused; serverless host cannot hold Socket.IO |

## 4. Builders, AI boundary and evaluation

**The rule:** the LLM performs exactly one step — parse free text into
structured intent `(budget, primary use, target, brands, avoidBrands,
formFactor, colour, notes, confidence, missingFields)`. It never sees the
catalog, selects parts, sets prices, checks compatibility or writes to the
database. Everything after intent is deterministic code; the guided form and
manual builder work with zero AI.

```text
free text (EN / BN / Banglish)
  → prompt v2 + strict JSON schema (fallback json_object) + Zod validation
  → user confirms or edits the brief
  → deterministic beam builder over in-stock approved products
  → RigCheck C1–C12 + wattage/PSU target + budget
  → swap suggestions → save / share → add all to cart (stock re-checked)
```

- **Prompt v2** adds multi-use rules (primary use + notes), peripherals
  exclusion, budget sanity bounds (৳5,000–৳20,00,000), avoid-brands,
  form-factor synonyms, Bangla currency variants (দেড় লক্ষ, আড়াই লক্ষ),
  display-target normalisation and injection resistance. Prompt v1 is kept in
  `apps/api/src/ai/prompts/v1.ts` for history.
- **Guardrails:** 10 extractions per 10 minutes and 60/day per user, 25 s
  provider timeout, latency/token usage stored in `ai_runs`, model and prompt
  version attributed server-side, raw model names hidden in buyer UI,
  `LLM_PROVIDER=mock` for offline dev/CI.
- **RigCheck** returns structured `pass / fail / pending / info` checks (C1–C12)
  covering CPU socket, memory type, case/support form factor, GPU clearance,
  cooler socket and clearance, PSU wattage + GPU recommendation + form factor,
  storage interface, required parts, stock and budget. `checkBuildDetailed` is
  the single source of truth; `validateBuild` wraps it. External/portable USB
  drives are rejected as system storage.
- **Manual PC Builder** uses the same engine: `POST /builds/check`,
  `POST /builds/parts` (server-annotated candidates via `candidateCompatibility`),
  `POST /builds/manual` (re-validates before saving), `POST /builds/:id/duplicate`.
  RAM and Storage accept up to 4 entries each (`build_items.position`); C2
  validates every RAM kit's type and C9 counts NVMe drives against M.2 slots
  and SATA drives against SATA ports. Drafts survive sign-in; public builds
  render at `/build/[slug]` with visitor remix; product pages pin a part into
  the builder (`?pin=`).

**Evaluation — `gpt-6-luna`, prompt v2, 30 scenarios** ([full table](ai-evaluation.md))

| Metric | Result | Target |
|---|---|---|
| Budget extraction accuracy | 100% (28/28) | ≥ 95% |
| Primary-use accuracy | 100% (29/29) | ≥ 90% |
| Brand preference precision / recall / F1 | 100% (4/4) / 100% / 100% | tracked |
| Clarification on missing fields | 100% (2/2) | ≥ 90% |
| Bangla / Banglish budget accuracy | 100% (5/5) | ≥ 90% |
| Schema-valid responses | 100% (30/30) | 100% |
| Latency p50 / p95 | 1,548 ms / 3,110 ms | tracked |
| Tokens avg per call / total | 2,055 / 61,664 | tracked |

The eval covers vague requests, an impossible ৳5,000 gaming budget, “1.5
lakh”, comma-formatted budgets, multi-use phrasing, peripherals and a prompt
injection attempt. A mock-provider eval gate runs in CI (`pnpm test`).

## 5. Architecture summary

| Layer | Choice |
|---|---|
| Web | Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4; in-house design tokens + `components/ui`; Sonner toasts; three.js for lazy 3D hero and Spec Bench |
| API | Express 4 + TypeScript + Zod 4 on Vercel serverless (`sin1`); `{ ok, data \| error }` envelope |
| Data | Hosted Supabase Postgres (RLS on, no public policies); postgres.js with `max: 1` + `serializeSql()` for Supavisor; 9 SQL migrations |
| AI | OpenAI `gpt-6-luna` via raw `fetch`; mock provider offline |
| Payments | Stripe PaymentIntents, signed webhook, refunds (test mode) + Cash on Delivery |
| Invoicing | `pdf-lib` A4 PDF (amounts labelled BDT) |
| Deploy | Vercel `rigbd-web` + `rigbd-api` from `production` only (previews disabled); GitHub Actions CI |

Key invariants: the API is the only data door; money, stock and compatibility
are server-authoritative; public reads use Next Data Cache + Vercel CDN
`s-maxage` while private reads stay `no-store`; `/sitemap.xml` is static hourly
ISR. Full detail — components, flows, caching TTLs, security model, failure
modes and decisions — is in **[ARCHITECTURE.md](ARCHITECTURE.md)**.

## 6. Data, licensing and responsible AI

- **Seed catalog:** 2,323 deduped candidates → 2,194 eligible → **1,660**
  products with complete required specs published (`research/raw/seed_catalog_v3.json`)
  → **1,655 active** after deactivating 5 bad-price rows and fixing 1 price.
  See [SEED_CATALOG_V3.md](../research/SEED_CATALOG_V3.md) and
  [DATA_SOURCES.md](DATA_SOURCES.md).
- **No republished copy or images:** descriptions are rewritten; product images
  are reference hotlinks for development (1,610 hotlinked, 0 in Supabase
  Storage, 45 missing) and must be replaced with licensed assets before any
  commercial launch. Brand names are used nominatively; RigBd is an independent
  academic/portfolio project.
- **Personal data:** only what checkout needs (name, phone, address, email).
  Demo passwords are never committed; live production credentials were rotated
  after the repository went public.
- **Responsible AI:** the model cannot invent products, prices or compatibility;
  confidence and missing fields drive clarification instead of guessing;
  prompt-injection cases are evaluated; outputs are logged without exposing
  model internals to shoppers.

## 7. GED 1005 rubric mapping

| Criterion | Evidence in RigBd | Status |
|---|---|---|
| Problem relevance | Real local pain (PC compatibility, budget, COD); clear user and outcome | ✅ |
| Prompt engineering quality | Versioned intent prompt (v1 → v2): strict schema, EN/BN/Banglish normalisation, budget bounds, avoid-brands, injection resistance, 30-scenario evaluation; [prompt log + enhanced prompt library](PROMPTS.md) turns short owner asks into expert-level prompts with outcomes | ✅ |
| Workflow design | AI extraction → human confirmation → deterministic builder → RigCheck → human swap → cart; guided form and manual builder need no AI | ✅ |
| Testing | 63 unit tests (RigCheck C1–C12 + multi-RAM/storage, builder, catalog facets, OAuth, API error boundary/request ids, refund/return helpers, mock eval gate), API suite 39 checks + Wave 2A flow 31 checks, Playwright E2E, production checks, CodeQL | ✅ local; CI integration/E2E pending |
| Output evaluation | Automated per-prompt metrics table with accuracy, F1, schema validity, latency and tokens — [ai-evaluation.md](ai-evaluation.md) | ✅ |
| Documentation | README, blueprint, architecture, roadmap, AI evaluation, prompt log + library, demo script, data sources, changelog | ✅ docs; slides/video pending |
| Responsible AI use | Data minimisation, strict schema + Zod, rate limits, timeout, telemetry, human-in-the-loop, no invented products, injection resistance | ✅ |
| Presentation | 3-minute demo script ready; live app, screenshots and shared build available | 🟡 video/slides pending |

## 8. Quality and verification

| Check | Current state |
|---|---|
| Static checks | `pnpm typecheck`, `pnpm --filter @rigbd/web lint`, `pnpm build` pass |
| Unit tests | **63** on Vitest 5.1.2: RigCheck/builder + multi-RAM/storage 33, catalog facets 14, Google OAuth helpers 4, API error boundary/request ids 4, order refund/return-workflow helpers 7, mock eval gate |
| CI | `.github/workflows/ci.yml`: install → typecheck → lint → test → build on `main` and `production`; `.github/workflows/codeql.yml` CodeQL `security-extended`; both branches protected (`production`: no force-push/deletion, enforced admins); 0 open Dependabot alerts |
| Integration & E2E | API suite 39/39 + Wave 2A API flow 31/31, Playwright builder 46/46, catalog 37 checks, auth/toasts/SEO checks, returns/refunds browser flow — run locally, not yet committed to CI |
| Real-model eval | `gpt-6-luna` v2, 30/30 scenarios — see [ai-evaluation.md](ai-evaluation.md) |
| Production checks | SEO 27/27, security 15/15, cache 19/19 (sitemap PRERENDER→HIT, API sitemap index CDN HIT, old passwords 401, new sessions on rotated JWT); Wave 1: nonce CSP + security headers live, 0 CSP violations in browser checks, Stripe Payment Element renders under policy |
| Security posture | Nonce CSP + security headers, restricted `next/image` hosts, `x-request-id` + sanitized 5xx, verified-purchase reviews (unique index), `ALLOW_DEMO_SEED` guard, **checkout idempotency**, **refund ledger + webhook dedupe**, secret scanning + push protection, Dependabot updates, CodeQL, private vulnerability reporting, protected branches, rotated demo credentials/JWT secrets |

**Known verification gaps:** API integration and Playwright suites are not
committed to CI; no automated accessibility/Lighthouse budgets; no error
tracking/alerting; 30-day Vercel usage reporting requires a Pro plan; Vercel
API env secrets need rotation after the 26–28 Dec unauthorized-commit incident
(see `CHANGELOG.md`).

## 9. Scorecard

| Area | Completion | Summary |
|---|---:|---|
| Identity & accounts | 86% | Password + Google OAuth, profile/addresses, DB-checked roles; no password reset/account UI/rate limits |
| Catalog & storefront UI | 95% | 1,655 SKUs, facets v3, redesign v2, PDP + Spec Bench; `ILIKE` search |
| SEO & metadata | 96% | robots, static ISR sitemap 1,679 URLs, metadata/JSON-LD/OG, noindex pages; Search Console pending |
| Google OAuth | 100% | Code flow via web origin, verified linking, real production sign-in linked |
| Cart | 96% | Server cart, stock caps, zones, add-build |
| Checkout & payments | 95% | COD + Stripe, zones, Pay-now retry, idempotency, failed/refunded webhooks + dedupe, partial/full refunds + ledger, fail-closed; receipt email/packing slip pending |
| Orders & fulfilment | 94% | v2 orders, timeline + dated events, returns/RMA, refunds, PDF invoice, staff queue, single-query hydration; pagination/admin detail UI pending |
| Roles & team | 68% | Roles, `/admin/users`, DB-checked auth; audit log/permissions/password reset pending |
| Admin console | 74% | Dashboard, banners, offers, products, orders, returns & refunds, team; catalog/reviews/inbox/analytics pending |
| Build Advisor | 92% | Prompt v2, strict schema, rate limits, swaps, handoff |
| Manual PC Builder | 93% | 8 slots + up to 4 RAM kits / 4 storage drives, chooser, RigCheck, drafts, share/remix, My builds |
| AI evaluation & guardrails | 88% | 30/30 v2 eval, mock gate, limits; cost/model comparison light |
| Messaging / realtime | 5% | Tables only |
| Testing & CI | 65% | 63 unit tests + CI + CodeQL; integration/E2E committed to CI pending |
| Docs & deliverables | 72% | Architecture, blueprint, roadmap, demo script, data sources, prompt library; slides/video/portfolio pack pending |
| Images & licensing | 20% | 1,610 hotlinks, 0 stored, 45 missing |
| Deployment, caching & ops | 92% | Production-only deploys, previews off, CSP/headers, Data Cache + CDN headers, sitemap ISR, protected branches; observability/Sentry, secret rotation and single home payload pending |

**Weighted completion ~86%** of blueprint scope; the plain average of the 17
rows is ~78% because messaging and image licensing are intentionally deferred.
Full gap list and priorities: **[ROADMAP.md](../ROADMAP.md)**.

## 10. Risks and mitigations

| Risk | Mitigation | Status |
|---|---|---|
| Marketplace scope drift | Single-vendor correction; seller surfaces removed; legacy tables hidden | 🟡 schema cleanup pending |
| AI misreads budget/use or is injected | Strict schema + Zod, sanity bounds, user confirmation, guided fallback, 30-scenario eval, injection cases | ✅ |
| AI cost or outage | One short call, rate limits, 25 s timeout, mock/guided fallback | ✅ |
| Payment staleness or bad webhook | Fail-closed provider, signature + order/amount/currency checks, succeeded/failed/refunded events with event-id dedupe, Stripe timeouts, reconcile + polling, idempotent checkout, real full/partial refunds with ledger | ✅ |
| Public repo leaks credentials | Rotated passwords/JWT secrets, env-only seeds requiring `ALLOW_DEMO_SEED=true`, secret scanning + push protection, Dependabot clean, protected `production` (no force-push), 14 unauthorized deployments purged after the 26–28 Dec incident | ✅ core; rotate Vercel API env secrets now |
| XSS / clickjacking / header gaps | Per-request nonce CSP (`proxy.ts`), nosniff + frame/referrer/permissions headers, restricted `next/image` hosts, sanitized 5xx + request ids | ✅ |
| Serverless invocation overrun | Next Data Cache, CDN cache headers, static ISR sitemap (no per-request paging) | ✅ implemented; monitor next cycle |
| Pooler throughput (`max: 1`) | Serialized query queue; N+1 fixes and pagination on roadmap | 🟡 |
| Images blocked or unlicensed | Branded fallback; migrate to licensed Supabase Storage assets | ⛔ roadmap |

## 11. Where to go next

Prioritized backlog, sprint plan and definition of done: **[ROADMAP.md](../ROADMAP.md)**.
Operational detail for contributors and agents: **[ARCHITECTURE.md](ARCHITECTURE.md)**
and **[AGENTS.md](../AGENTS.md)**.
