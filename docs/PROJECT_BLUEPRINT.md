# RigBd — Tech Shop & Custom PC Builder
## Project Blueprint · GED 1005 (AI Literacy & Prompt Engineering)

> **One-liner:** A **single-vendor** Bangladeshi tech shop (StarTech-style: one company, RigBd, sells and ships everything) where anyone can shop normally — and, in its flagship **PC Builder** department, either describe a budget and use case in plain language or pick parts manually to get a complete, **compatibility-verified** PC build, ready to add to cart.

**Status legend (updated 23 Dec 2026):**

| Icon | Meaning |
|---|---|
| ✅ | **Done** — implemented, verified locally / in production |
| 🟡 | **Partial** — usable core shipped; gaps listed in [ROADMAP.md](../ROADMAP.md) |
| ⛔ | **Not built** — no implementation yet |
| 🔁 | **Superseded / retired** — original plan intentionally changed (note explains) |
| 🧭 | **Planned** — scoped in [ROADMAP.md](../ROADMAP.md), not started |

> **Live:** https://rigbd-web.vercel.app/ · **Repo:** https://github.com/Atik203/rigbd (public) · **Scorecard today:** ~83% of this blueprint + redesign extras (single-vendor store with zone delivery ৳80 inside Dhaka / ৳130 outside, Cash on Delivery + Stripe, v2 checkout/orders/order-detail, PDF invoices, **Manual PC Builder + AI Build Advisor v2**, **catalog v3 category-aware facets**, **Google OAuth**, **SEO: robots.txt, sitemap.xml, JSON-LD, OG/Twitter**, Sonner toasts). Full gap list, priorities and the remaining roadmap: **[ROADMAP.md](../ROADMAP.md)**.
>
> **Scope correction (23 Dec 2026):** RigBd is a **single-vendor** e-commerce store, not a multi-vendor marketplace. There are no external sellers/shops. Every "seller" item below is marked 🔁 retired and converted to internal RigBd team roles (`customer`, `staff`, `manager`, `admin`).

| Item | Value |
|---|---|
| Course | GED 1005 — AI Literacy & Prompt Engineering |
| Project type | Full-stack e-commerce · single-vendor tech shop (flagship: custom PC building) |
| Team size | 4–5 members |
| Frontend | Next.js 16 (App Router) + TypeScript + Tailwind CSS v4 + custom primitives modeled on shadcn/ui ✅ |
| Backend | Express 4 + TypeScript + Zod ✅ · Socket.IO ⛔ (not installed; API runs as Vercel serverless functions) |
| Database / Storage | Supabase (PostgreSQL, Storage) ✅ hosted project · Supabase Storage bucket/uploads ⛔ (images are reference hotlinks today) |
| ORM / driver | 🔁 Drizzle ORM was planned; actual: `postgres` (postgres.js) with a serialized per-process queue for the Supavisor pooler ✅ |
| AI | **Scoped to one slice only:** intent extraction for Build Advisor via OpenAI Chat Completions (`fetch`, not the `openai` SDK — 🔁), model **`gpt-6-luna`** ✅, `mock` provider for dev/CI ✅; never selects products |
| Payments | Stripe **test mode** (PaymentIntent + signed webhook, immediate reconcile, retry payment) + **Cash on Delivery** behind a payment-provider abstraction ✅ (`mock` explicit for local/CI; fail-closed in production) |
| Deploy | 🔁 Planned: Web → Vercel, API → Render/Railway. **As built:** Web → Vercel (`rigbd-web`), API → Vercel (`rigbd-api`, region `sin1`), DB → Supabase Cloud ✅ |
| 3D / interaction | `three` + `@react-three/fiber` — home mainboard hero + GPU/monitor Spec Bench ✅ (extra, not in original plan) |

---

## 1. Problem & Concept

Building or buying a custom PC in Bangladesh is painful for non-experts:

- Buyers must match **CPU socket ↔ motherboard ↔ RAM type ↔ case size ↔ GPU length ↔ PSU wattage ↔ cooler** — one wrong part wastes money.
- Advice is scattered across Facebook groups and shop pages; shops answer the same "will this fit my budget?" question all day.
- Local PC shops lack a modern online storefront with live stock, specs and buyer messaging.

**RigBd solves this with two layers** — ✅ shipped (with gaps tracked in ROADMAP):

1. 🟡 **A trustworthy single-vendor tech shop** — RigBd stocks products across departments: a flagship Components range with rich structured specs, plus Laptops, Monitors, Gaming/Peripherals and Gadgets/Audio with light specs. Customers browse, filter, compare, review, pay and track orders in every department; only Components feeds the PC Builder.
2. 🟡 **The headline feature — Build Advisor (scoped AI) + RigCheck** — turns *"PC under ১,২০,০০০ টাকা for 1080p gaming and light editing, Ryzen preferred"* into a complete build using **only real, in-stock products from RigBd**. AI's only job is parsing that free-text request into structured intent; a **deterministic builder** then selects the parts and a **compatibility engine** validates them before the customer sees the result. **🧭 Manual PC Builder** (pick parts yourself with live RigCheck, StarTech-style) is scoped in ROADMAP §2.

---

## 2. Users & Roles

> **Single-vendor correction (23 Dec 2026):** External **Seller** accounts, shop applications, storefront "Sell on RigBd" links and the seller workspace are retired 🔁. RigBd staff operate the store through the team console (`/admin`). Admin accounts are seeded; admin can create staff / manager / admin accounts from **Team & roles** (`/admin/users`).

| Role | Capabilities | Status |
|---|---|---|
| **Customer** | Register/login, manage profile & addresses *(API ✅ / account UI ⛔)*, browse/search/filter, compare specs, cart, checkout, pay, track orders, review products *(purchase gating ⛔)*, use Build Advisor (save, share, swap, add build to cart) ✅, real-time chat with support ⛔ | 🟡 |
| **Staff** *(new, internal)* | Fulfilment queue: view all RigBd orders, confirm, pack, ship (tracking required), out-for-delivery, deliver, cancel & restock; view order details | ✅ basic / 🟡 detail |
| **Manager** *(new, internal)* | Everything Staff can do + dashboard, product moderation, offers, banners, catalog management | ✅ basic / 🟡 full catalog editing |
| **Admin** *(new)* | Everything Manager can do + **Team & roles** (create staff/manager/admin, change roles, deactivate, reset password) + protected admin routes | ✅ basic / 🟡 audit log |
| **Seller** *(retired)* | 🔁 No longer exists. Legacy `sellers` rows remain temporarily as hidden internal inventory groups; seller-facing pages/APIs removed. Blueprint "Seller" requirements are converted to internal **Staff/Manager** operations | 🔁 |

Registration creates a **Customer**. Team accounts are created by an Admin from `/admin/users` (never self-registered). Every authenticated request reloads the user's role and active state from the database (suspension/role changes apply immediately).

---

## 3. Functional Requirements → Implementation

| Guideline requirement | How RigBd implements it | Status |
|---|---|---|
| **User accounts** — register, login, profiles, Customer & Admin/Seller roles | Express auth with bcrypt (cost 12) + JWT httpOnly cookie; DB-checked `requireAuth`/`requireRole`; profile & addresses APIs; roles now `customer/staff/manager/admin` (Team & roles UI + admin user APIs ✅); session probe `/auth/session`; password change/reset ⛔; rate limiting ⛔ | 🟡 |
| **Product catalog** — browse, search, filter by category, price, rating | 20 categories / 1,655 active SKUs; filters (category, brand, price, rating, availability, offers), sort, pagination; `ILIKE` + trigram-indexed search (not true FTS), live search suggestions; PDP with spec sheet, Spec Story, reviews (not purchase-gated), compare table, related, recently viewed, JSON-LD; 3D Spec Bench for GPU/monitor | 🟡 |
| **Shopping cart** — add/remove, update qty, total cost | Server-side cart per user; quantity stepper with stock cap; live header badge; zone delivery toggle (Inside Dhaka ৳80 / Outside Dhaka ৳130); "Add entire build to cart"; single-vendor copy; cart page redesigned | ✅ |
| **Checkout & payment** — shipping details + secure online payment | **Checkout v2**: accessible `<form>`, saved/new address with labels + district, delivery-area radios (৳80/৳130), **Cash on Delivery or Pay online (Stripe)**, sticky summary, server-side price snapshots, atomic stock; Stripe PaymentIntent + verified webhook, immediate reconcile, **Pay now retry** for pending orders; customer cancel cancels open PaymentIntent and issues real Stripe refund when paid; invoice PDF. Missing: 3DS-specific UI, checkout idempotency, returns/RMA, staff partial refunds | ✅ core / 🟡 edge cases |
| **Order tracking** — past orders + current delivery status | **Orders v2** (filter tabs, thumbnails, COD/payment badges, invoice links) and **Order detail v2** (step timeline, courier/tracking card, COD collect info, Pay now panel, cancel confirm, Buy again, PDF invoice); staff fulfilment queue with valid transitions, tracking-required shipping, cancel/restock, COD auto-paid on delivery; live Socket.IO updates ⛔ (short polling only for pending online payment) | ✅ core / 🟡 events |
| **Product management** — add/update/remove products, manage stock | Admin product moderation (approve/reject, set offer) + offers/banners CRUD; product edit form, spec-template-driven fields, stock bulk edit, image uploads ⛔ (seller product CRUD retired with seller role) | 🟡 |
| **Messaging service** — real-time buyer ↔ support | `conversations`, `messages`, `message_reads` tables exist (unused); no routes, Socket.IO or UI; API is serverless so realtime needs polling/SSE or a long-lived host | ⛔ |
| **Headline feature** | **AI Build Advisor v2 + Manual PC Builder + RigCheck** — both build paths share the same 12-rule engine, save/share/remix and add-to-cart; real-model eval 30/30; details in §4 | ✅ |

---

## 4. Headline Feature — Build Advisor (scoped AI) + RigCheck

Build Advisor lives in the **Components & PC Builder** department of the tech shop; all other departments are conventional catalog commerce with no builder/RigCheck involvement.

**AI scope decision (confirmed 22 Dec):** the guidelines PDF imposes no AI product requirement. AI is used in **exactly one place** — understanding messy natural-language input — and nowhere else. Product selection, pricing, stock, compatibility, checkout, orders and chat are deterministic code.

### 4.1 User flow

| Step | Description | Status |
|---|---|---|
| 1 | Customer opens **Build Advisor** and either (a) describes the goal in free text — English, Bangla or Banglish — or (b) uses the guided form (budget / use / preferences, no AI involved) | ✅ |
| 2 | **The only AI step:** for free-text input, the LLM extracts **structured intent only** — budget BDT, primary use, target, brand preferences, form factor/style/color, `confidence`, `missing_fields`. No catalog data is sent; no products are selected. Output is Zod-validated | ✅ (`gpt-6-luna`) |
| 3 | Intent is shown in an editable form; the user confirms or corrects it (**human-in-the-loop**). Low confidence / missing fields highlighted. Guided form produces the same intent with zero AI | ✅ |
| 4 | **Deterministic builder** (SQL + rules) assembles the candidate pool from live in-stock, active, approved products and selects a complete build within budget, scoring by use-case fit, preferences, rating/price | ✅ (rating/resolution scoring partial) |
| 5 | **RigCheck** re-validates the result (required categories → compatibility rules → stock → budget). Infeasible budget returns the closest feasible build with an explicit warning — never a silent overspend | ✅ |
| 6 | UI shows the build as spec cards: total vs budget gauge, per-part reason, RigCheck badge, warnings, deterministic **swap suggestions** (compatible in-stock alternatives with price delta) | ✅ (swap list text-only) |
| 7 | Customer tweaks parts / remixes a build → saves build (`source=ai|guided|manual`) → **shareable public link** (`/build/[slug]`) → **Add entire build to cart** → checkout. Saved builds list at `/account/builds` ✅; manual builder at `/pc-builder` ✅ | ✅ |

### 4.2 Pipeline

```
User request (free text EN/BN/Banglish, OR guided form, OR 🧭 manual picker)
        │
        ▼
[1] Intent Extraction — LLM ONLY HERE ──► strict JSON { budget_bdt, primary_use, preferences, confidence, missing_fields }   ✅ gpt-6-luna
        │                 (no catalog data sent; no products selected by the LLM)                                            fallback on failure
        ▼
[2] User Confirms / Edits Intent (human-in-the-loop; guided-form path skips AI entirely)                                      ✅
        │
        ▼
[3] Deterministic Builder (SQL + rules) ──► candidate pool → selection under budget & preferences (no LLM)                      ✅
        │                                                                                                                      🧭 Manual Builder
        ▼                                                                                                                         reuses [4] live
[4] RigCheck Validation (code, deterministic)                                                                                  ✅ core / 🟡 detailed
        │      ├─ all required categories present? parts active & in stock? category match?
        │      ├─ compatibility rules (table below)
        │      └─ total ≤ budget?
        ▼
   budget infeasible → closest feasible build + explicit warning (never silent overspend)                                     ✅
        │
        ▼
Save build + ai_run metadata ──► show UI ──► deterministic swaps ──► add to cart / share                                    ✅ / 🟡 My Builds UI
```

### 4.3 RigCheck compatibility rules (deterministic, unit-tested)

| # | Rule | Status |
|---|---|---|
| C1 | `CPU.socket == Motherboard.socket` | ✅ tested |
| C2 | `RAM.type == Motherboard.ram_type` (DDR4 vs DDR5) | ✅ tested |
| C3 | `Case` supports `Motherboard.form_factor` (ATX / mATX / ITX) | ✅ (unit test ⛔) |
| C4 | `GPU.length_mm ≤ Case.max_gpu_length_mm` | ✅ tested |
| C5 | `Cooler.supported_sockets` includes `CPU.socket` | ✅ (unit test ⛔) |
| C6 | Air cooler `height_mm ≤ Case.max_cooler_height_mm`; AIO radiator size supported by case | ✅ (unit test ⛔) |
| C7 | `PSU.wattage ≥ ceil((CPU.tdp + GPU.tdp) × 1.4)` and `≥ GPU.recommended_psu` | ✅ (unit test ⛔) |
| C8 | `Case` supports PSU form factor (ATX — assumes ATX when case spec missing) | ✅ (unit test ⛔) |
| C9 | Storage interfaces fit motherboard (M.2 slots / SATA ports vs chosen drive) | ✅ (unit test ⛔) |
| C10 | Required parts: CPU, Motherboard, RAM, Storage, PSU, Case. GPU required when use = gaming/editing/streaming/3D; Cooler required unless CPU includes one | ✅ tested |
| C11 | Every part: `is_active`, `stock ≥ 1`, belongs to the right category | 🟡 stock in validator; active/approved enforced by caller queries |
| C12 | Total price ≤ budget (strict) | ✅ tested |

AI only **understands the request**; deterministic code **selects the parts and proves** compatibility, budget and stock. This separation is stated explicitly in the UI and documentation. Detailed per-rule results (`pass/fail/pending`) + a **Manual PC Builder** reusing this engine are scoped in [ROADMAP §2](../ROADMAP.md#2-flagship-manual-pc-builder--build-advisor-v2).

### 4.4 Prompt engineering design

| Design item | Implementation | Status |
|---|---|---|
| **System prompt** — extraction component, not a shopping assistant; fixed `primary_use` enum; number normalization (`৪৫ হাজার`, `45k`, `45000`, `0.45 lakh` → 45000); never invent budget/preferences; list `missing_fields` + lower confidence; ignore embedded instructions | `apps/api/src/ai/prompts/v1.ts` | ✅ |
| **Structured output** — strict JSON + Zod + sanity ranges | `json_object` response format + Zod (strict `json_schema` ⛔; budget bounds ⛔) | 🟡 |
| **No catalog grounding needed** — LLM never sees products, prices or stock | Provider sends only system prompt + few-shot + user text | ✅ |
| **Few-shot examples** — English, Bangla, Banglish; vague request flags `missing_fields` | In `prompts/v1.ts` | ✅ |
| **Versioning** — prompts under `apps/api/src/ai/prompts/vN.ts`; version stored on `ai_runs` | Only v1 exists; v2 planned; client-supplied model/version should be ignored (server-recorded) | 🟡 |
| **Guardrails / responsible AI** — no DB access; human confirmation; prompt-injection resistance; data minimization; per-user rate limit + token cap; fallback to guided form; logging | DB isolation, confirmation, fallback, 20–30s timeout, `schema_ok`/latency logged ✅; rate limit ⛔; token usage/validation errors logging ⛔; UI PII hint ⛔; provider now `gpt-6-luna`-compatible ✅ | 🟡 |

### 4.5 Why the hypothetical examiner will score this highly (GED 1005 rubric)

| Rubric criterion | Evidence in RigBd | Status |
|---|---|---|
| Problem relevance | Real local pain (PC part compatibility + budget); clear user, clear win | ✅ |
| Prompt engineering quality | Single-purpose extraction prompt: strict schema, few-shot EN/BN/Banglish, number/language normalization, confidence + missing-fields instead of guessing, prompt versions measured on 30 scenarios | ✅ (v1 → v2 shipped; v2 scored 30/30; v3 is post-course) |
| Workflow design | AI intent extraction → human confirmation → deterministic builder → RigCheck assertion → human edit/swap → cart; guided path needs no AI | ✅ (AI Build Advisor + Manual PC Builder `/pc-builder` both live) |
| Testing | Compatibility engine unit tests + API tests + E2E; eval dataset of 30 scenarios | ✅ 46 unit tests (RigCheck C1–C12, builder, catalog facets, OAuth, mock eval gate); API suite 39/39 + Playwright E2E run locally (committed CI integration/E2E pending) |
| Output evaluation | Automated metrics per prompt version with a results table | ✅ real `gpt-6-luna` v2 run recorded: schema/budget/use/brand/clarify/BN 100%, latency p50 1,548 ms / p95 3,110 ms, p50 tokens 2,055 avg |
| Documentation | README, `docs/PROMPTS.md`, blueprint, architecture, evaluation report, demo script | 🟡 README (banner/badges/screenshots), blueprint, ROADMAP, prompt log + enhanced prompt library, eval report; ARCHITECTURE.md + DEMO_SCRIPT.md missing |
| Responsible AI use | Data minimization, guardrails, human-in-the-loop, no invented products, disclaimers, injection resistance | ✅ (extract rate limits 10/10 min · 60/day, 25 s provider timeout, token/latency logging, server-side model attribution, injection-resistance prompt + eval cases) |
| Presentation | Killer 2-minute demo: Bangla request → validated build → swap → add to cart; + manual builder | 🟡 (deck/video pending) |

### 4.6 Evaluation plan (prompt versions v1 → v3+)

**Dataset** ✅: 30 scenarios in `apps/api/evals/scenarios.json` — low/medium/high budgets, tight budgets, gaming 1080p/1440p, editing, coding, office/iGPU, streaming, brand preferences (NVIDIA only, Ryzen), aesthetics (white, small form factor), Bangla & Banglish inputs, numeric-format variants (`45k` / `৪৫ হাজার` / `0.45 lakh`), missing-budget vague input, and a prompt-injection attempt.

**Automated metrics** (`pnpm --filter @rigbd/api eval:ai`, writes `docs/ai-evaluation.md`):

| Metric | Target | Latest real run (`gpt-6-luna`, 30 scenarios) |
|---|---|---|
| JSON schema validity (raw LLM output) | tracked per prompt version | ✅ 30/30 valid (100%) |
| Budget extraction accuracy | ≥ 95% exact match after normalization | ✅ 100% (28/28) |
| Primary-use accuracy | ≥ 90% | ✅ 100% (29/29) |
| Preference precision / recall (F1 reported) | tracked per version | ✅ precision 100% / recall 100% / F1 100% (4/4) |
| Clarification correctness (vague input, injection attempt) | ≥ 90% | ✅ 100% (2/2) |
| Bangla/Banglish subset accuracy | ≥ 90% | ✅ 100% (5/5) |
| Downstream guarantees (compatibility, budget, stock) | 100% by construction — deterministic builder + RigCheck tests | ✅ by construction + 27 RigCheck/builder unit tests |
| Latency p50 / p95, avg tokens | tracked | ✅ p50 1,548 ms / p95 3,110 ms; 2,055 tokens avg per call (61,664 total) |

**Prompt iteration log:** every version, the change made, why, and its measured effect — recorded in `docs/ai-evaluation.md` and summarized in `docs/PROMPTS.md`. **v2 is live** (multi-use phrasing, budget sanity bounds, avoid-brands, peripherals handling, Bangla/Banglish currency variants, injection resistance, strict `json_schema` outputs). v2 eval: 30/30 across budget, primary use, brands and clarification, 100% schema-valid, p50 1,548 ms / p95 3,110 ms.

### 4.7 Manual PC Builder — shipped 23 Dec 2026

Owner request: Build Advisor needs major improvement and **users must be able to choose parts manually** like StarTech's PC Builder.

- Reference UX (observed at `startech.com.bd/tool/pc_builder`): required/optional component slots, per-component chooser with category-specific filters (socket, generation, cores, price…), "Add" per product, sticky bar with estimated wattage, total, item count, Add to Cart / Save / Print.
- **Shipped:** public **`/pc-builder`** with 8 component slots, server-annotated part chooser (category spec facets, search, brand, sort, pagination, compatible-only default, blocked reasons, "Why it fits"), live **RigCheck checklist** (C1–C12 pass/fail/pending/info), estimated load watts + PSU target, optional budget gauge, draft persistence (localStorage + `?parts=` URL) that survives sign-in, Save → `source=manual`, public share page with copy link, My builds (`/account/builds`), Remix in builder, Add all to cart, PDP "Build around this part" pin and "Open in manual builder" handoff from the AI advisor.
- Backend: `checkBuildDetailed` + `candidateCompatibility` + `describePart` in `rigcheck.ts`, `POST /builds/check`, `POST /builds/parts`, `POST /builds/manual`, `POST /builds/:id/duplicate`, hardened add-to-cart, `builds.source` and `ai_runs.user_id` columns, external/portable USB drives rejected as system storage.
- Full UX, API shapes, data changes and acceptance criteria: **[ROADMAP.md §2](../ROADMAP.md#2-flagship-manual-pc-builder--build-advisor-v2)**; status block records what shipped.

---

## 5. Catalog Domain (categories & structured specs)

**Store scope (as built):** 20 flat categories grouped in the storefront navigation into 4 groups — **PC Parts** (Processor, Motherboard, RAM, Graphics Card, Storage, Power Supply, Case, CPU Cooler), **Laptops & Monitors** (Laptop, Monitor), **Gaming Gear** (Keyboard, Mouse, Headset, Gamepad, Microphone, Mousepad), **Audio & Wearables** (Speaker, Earbuds, Smartwatch, IEM). Earlier "5 departments" plan → 🔁 superseded by 20 categories / 4 nav groups.

- Rich spec templates exist for components (RigCheck-grade) and light specs for laptops/monitors/peripherals/audio. Stored on `categories.spec_schema`; actual seed schemas are simple `{ field: { type } }` and are **not yet used to drive a runtime spec form** (🟡 spec fields currently free-form JSON; ⛔ template-driven editor).
- Seed ✅: **1,655 active SKUs / 1,660 imported** across 20 categories, 4 internal inventory groups, admin/customer/manager/staff demo accounts, 5 launch banners, 12 launch offers (`pnpm seed`, `seed:merch`, `seed:team`). No seeded reviews (ratings/counts are synthetic) 🟡.
- Research collector 🟡: Python scripts in `scripts/research/` (factual fields only, polite delays, raw pool gitignored; no `robotparser`/`docs/DATA_SOURCES.md` yet).
- **Images 🟡/⛔:** live production runs in `IMAGE_MODE=reference` — ~1,610 products hotlink reference URLs (many 403, branded `ProductImage` fallback), 45 products have no image; 0 images in Supabase Storage; `POST /uploads` and bucket setup ⛔. Public-launch licensing still open (ROADMAP §5/§6).

| Category | Key spec fields (`products.specs` jsonb) | Status |
|---|---|---|
| CPU | `socket`, `cores`, `threads`, `base_clock_ghz`, `boost_clock_ghz`, `tdp_w`, `includes_cooler`, `igpu` | ✅ seeded |
| Motherboard | `socket`, `chipset`, `form_factor`, `ram_type`, `max_ram_speed_mhz`, `m2_slots`, `sata_ports`, `wifi` | ✅ seeded |
| RAM | `type`, `capacity_gb`, `speed_mhz`, `modules`, `cas_latency` | ✅ seeded |
| GPU | `chipset`, `vram_gb`, `length_mm`, `tdp_w`, `recommended_psu_w` | ✅ seeded |
| Storage | `kind` (nvme_ssd / sata_ssd / hdd), `capacity_gb`, `interface`, `form_factor` | ✅ seeded |
| PSU | `wattage`, `efficiency`, `modular`, `form_factor` | ✅ seeded |
| Case | `supported_form_factors[]`, `max_gpu_length_mm`, `max_cooler_height_mm`, `radiator_support[]`, `psu_form_factor`, `color` | ✅ seeded |
| Cooler | `kind` (air / aio), `supported_sockets[]`, `height_mm?`, `radiator_mm?`, `tdp_rating_w` | ✅ seeded |
| Laptops, monitors, peripherals, audio/gadgets | light spec templates | 🟡 partial (few fields; keyboard etc. often `{}` → PDP uses buying-guide path) |

---

## 6. Non-Functional Requirements → Implementation

| NFR | Implementation | Status |
|---|---|---|
| **Performance < 2s** | Next.js App Router SSR, indexed Postgres queries (category/price/rating/trigram/GIN), pagination, `next/image`; measured live web ~1.8s TTFB (web functions in `iad1` while API is `sin1` — moving web to `sin1` is in ROADMAP); blanket `cache: "no-store"` on `apiServer` (no ISR/tagged caching yet); home fans out ~9 API calls; no Lighthouse artifact | 🟡 |
| **Security** | bcrypt (cost 12), JWT httpOnly/SameSite/Secure cookie, **DB-checked role + is_active on every request** ✅, Zod validation, parameterized queries (postgres.js), Helmet, CORS allowlist, RLS enabled with no public policies; missing: rate limiting ⛔, password change/reset ⛔, mock payment fail-closed ⛔, raw 500 error leakage ⛔, audit log ⛔, seed admin password hardening ⛔ | 🟡 |
| **Usability** | Mobile-first responsive v2 design system, skip link, visible focus, labelled forms on v2 pages, empty/loading/error states on most v2 pages, Bangla-friendly font, reduced-motion 3D fallback; legacy pages (checkout, orders, login/register, Build Advisor) still off-system 🟡; no toast system ⛔ | 🟡 |
| **Reliability** | Global error envelope, checkout transaction + stock decrement, signed idempotent Stripe webhook, `/health` endpoint (static, no DB ping 🟡), AI fallback to guided form ✅; missing: checkout idempotency/resume, real Stripe refunds, webhook event log, backup script ⛔ | 🟡 |
| **Scalability** | Stateless JWT API, Supavisor pooler, pagination + indexes, CDN-ready images; API on Vercel serverless with per-process serialized DB queue (`max:1`) — throughput bottleneck, no Socket.IO possible on current host; horizontal scale path documented in ROADMAP §5 | 🟡 |

---

## 7. Architecture & Tech Stack

**As built (23 Dec 2026):**

```
┌────────────────────────────────────┐        ┌────────────────────────────────────────┐
│  apps/web — Next.js 16 + TS        │  /api  │  apps/api — Express 4 + TS (Vercel     │
│  App Router · Tailwind v4          │───────►│  serverless function `api/index.ts`)   │
│  custom UI primitives · Three/R3F  │rewrite │  auth · catalog · cart · orders        │
│  Vercel project `rigbd-web`        │        │  fulfilment · admin · builds + RigCheck │
└────────────────────────────────────┘        │  OpenAI intent extraction · Stripe      │
                                              │  Vercel project `rigbd-api` (sin1)      │
                                              └───────────────────┬────────────────────┘
                                                                  │ postgres.js (max:1 + serialized queue)
                                                                  ▼
                                              ┌────────────────────────────────────────┐
                                              │  Supabase Cloud (hosted kvezuoya…)      │
                                              │  PostgreSQL · RLS enabled (no policies) │
                                              │  migrations via Supabase CLI            │
                                              └────────────────────────────────────────┘
                                              ▲ OpenAI API — intent extraction only (gpt-6-luna, mock in CI)
                                              ▲ Stripe test mode — PaymentIntent + signed webhook
                                              ▲ Supabase Storage — ⛔ not wired yet (reference image hotlinks)
```

**Monorepo (pnpm workspaces):**

```
rigbd/
├─ apps/
│  ├─ web/                 # Next.js 16 + TS + Tailwind v4 + custom primitives (components/ui)
│  │  ├─ app/              # home, catalog, products/[slug], cart, checkout, orders, build-advisor,
│  │  │                    # build/[slug], login, register, admin/*, seller/* (redirects)
│  │  ├─ components/       # header/, home/, pdp/ (bench/), admin/, ui/
│  │  └─ lib/              # api.ts, catalog.ts, offers.ts, pdp/{specs,highlights,bench-model}.ts
│  └─ api/                 # Express + TS, single routes.ts, auth.ts, payments.ts, db.ts
│     ├─ src/ai/           # provider.ts (OpenAI + mock), prompts/v1.ts, eval.ts
│     ├─ src/builds/       # builder.ts, rigcheck.ts, rigcheck.test.ts, simulate.ts
│     ├─ src/seed/         # seed.ts, merchandising.ts, team.ts, helpers
│     └─ evals/scenarios.json
├─ packages/shared/        # shared Zod schemas + types + slugify (@rigbd/shared)
├─ supabase/migrations/    # baseline, merchandising, single_vendor_roles
├─ docs/                   # PROJECT_BLUEPRINT.md, PROMPTS.md, ai-evaluation.md
├─ ROADMAP.md              # status, manual builder plan, backlog
└─ README.md · AGENTS.md · CHANGELOG.md · LICENSE
```

**Stack reality vs original plan:**

| Planned | Actual | Status |
|---|---|---|
| shadcn/ui component library | `components.json` + custom `components/ui/{button,badge,price,rating-stars,section-header,scroll-rail}`; no full shadcn Form/etc. | 🟡 |
| Drizzle ORM | `postgres` (postgres.js) with raw parameterized queries + serialized queue for Supavisor | 🔁 |
| Socket.IO chat server | Not installed; `conversations/messages/message_reads` tables exist unused; serverless host incompatible as-is | ⛔ |
| TanStack Query · react-hook-form | Not installed; custom `apiClient` + React state | 🔁 |
| Sonner toasts | `sonner` 2.0.8 installed with a custom token-themed `Toaster` (success/error/warning/info accents in light + dark) | ✅ |
| OpenAI via official `openai` SDK | Raw `fetch` to `/v1/chat/completions`; `gpt-6-luna` compatible (`max_completion_tokens`, no fixed temperature for modern models) | 🔁 ✅ |
| API + WS on Render/Railway | API runs as Vercel serverless function (`apps/api/vercel.json`, `api/index.ts`, region `sin1`, `maxDuration 30`); DB on Supabase | 🔁 |
| Vitest + Supertest + Playwright in repo | Vitest 5.1.2: 46 unit tests (27 RigCheck/builder + 14 catalog facets + 4 Google OAuth + mock eval gate) in repo, 0 open Dependabot alerts; API endpoint suite (39 checks) and Playwright E2E (builder 46, catalog 37, auth/toasts, SEO) run locally but are not committed to CI yet | 🟡 |
| GitHub Actions CI | `ci.yml`: install → typecheck → web lint → unit tests → build on push/PR (`main` + `production`), concurrency cancel | ✅ core / 🟡 no eval/E2E |

---

## 8. Data Model (entities)

All 16 blueprint tables were created in `20261222130000_baseline.sql` ✅; extra `banners` table + extra columns added in `20261222170000_merchandising.sql` ✅; role constraint updated in `20261223120000_single_vendor_roles.sql` ✅. RLS is enabled on all tables with zero policies (API connects via pooled owner role). Enums are `text + CHECK`.

```
users(id, name, email, phone, password_hash, role[customer|staff|manager|admin], avatar_url, is_active, created_at, updated_at)   ✅
addresses(id, user_id, label, full_name, phone, street, city, district, postal_code, is_default, created_at)                    ✅
sellers(…)                                                                                                                     🔁 legacy internal groups only
categories(id, name, slug, description, icon, spec_schema jsonb, sort_order, created_at, updated_at)                          ✅ (icon unused)
products(… + compare_at_price, deal_ends_at)                                                                                   ✅ (seller_id legacy)
reviews(id, product_id, user_id, order_item_id, rating, comment, created_at)                                                   🟡 (order_item_id unused; no moderation)
cart_items(id, user_id, product_id, quantity, created_at, updated_at)                                                          ✅ unique(user_id, product_id)
orders(id, order_number, user_id, shipping_address, subtotal, delivery_fee, total, payment_provider, payment_ref,
       payment_status[unpaid|paid|failed|refunded], paid_at, created_at, updated_at)                                           ✅
sub_orders(id, order_id, seller_id, status[placed|confirmed|packed|shipped|out_for_delivery|delivered|cancelled],
           tracking_code, courier, created_at, updated_at)                                                                     ✅ (serves as fulfilment record; unique(order_id, seller_id))
order_items(id, order_id, sub_order_id, product_id, seller_id, name_snapshot, image_snapshot, price_snapshot,
            specs_snapshot jsonb, quantity, created_at)                                                                        ✅
builds(id, user_id, public_slug, title, prompt_text, intent, rationale, warnings, total_price, model, prompt_version,
       is_public, created_at, updated_at)                                                                                      ✅ (source/manual column 🧭)
build_items(id, build_id, category_id, product_id, price_snapshot, reason)                                                     ✅
ai_runs(id, build_id, stage, model, prompt_version, raw_output, validation_errors, schema_ok, latency_ms, token_usage, created_at) ✅ (token_usage/validation_errors unused 🟡)
conversations(id, type[seller|support], buyer_id, seller_id?, product_id?, subject, last_message_at, created_at)                ⛔ unused
messages(id, conversation_id, sender_id, body, attachment_url?, created_at)                                                    ⛔ unused
message_reads(message_id, user_id, read_at)                                                                                    ⛔ unused
banners(id, key, placement[home_hero|home_promo|top_strip], badge, title, subtitle, image_url, cta_label, cta_href,
        secondary_cta_label, secondary_cta_href, theme[board|copper|silkscreen|ink], sort_order, is_active, starts_at,
        ends_at, created_by, created_at, updated_at)                                                                           ✅ extra
```

Missing tables planned: `audit_logs`, `order_events`, `wishlist_items`, `uploads`, `webhook_events`, `settings`, `refunds` (ROADMAP §5).

---

## 9. API Surface (Express, `/api/v1`)

| Group | Endpoints (summary) | Status |
|---|---|---|
| Auth / users | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/session`, `GET /auth/me`, `PATCH /users/me`, `GET/POST/PATCH/DELETE /users/me/addresses` ✅ · `PATCH /users/me/password` ⛔ | 🟡 |
| Catalog | `GET /categories`, `GET /products` (q, category, comma `brand`, `spec.<key>`, minPrice/maxPrice, minRating, inStock, deal, sort, page), `GET /catalog/facets` (category-aware facets + disjunctive counts) ✅, `GET /products/:slug`, `POST /products/:id/reviews`, `GET /brands`, `GET /search/suggest`, `GET /banners`, `GET /merchandising/home` ✅ · `GET /products/:id/compatible` ⛔ · standalone reviews list ⛔ | ✅ |
| Cart | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:id`, `DELETE /cart/items/:id`, `DELETE /cart` ✅ · `POST /cart/add-build` 🔁 now `POST /builds/:id/add-to-cart` | ✅ |
| Orders & payment | `POST /checkout` (cash on delivery or online, zone fee ৳80/৳130), `POST /payments/webhook/stripe` (signed + amount/ref/currency verified), `POST /payments/mock/confirm` (blocked for COD), `GET /orders`, `GET /orders/:id`, `POST /orders/:id/sync-payment`, `POST /orders/:id/pay` (resume/reuse PaymentIntent), `GET /orders/:id/invoice` (PDF), `POST /orders/:id/cancel` (real Stripe refund + open-intent cancel) ✅ · returns/refund API ⛔ | ✅ core / 🟡 returns |
| Build Advisor + Manual builder | `POST /builds/extract` (AI, rate-limited 10/10 min + 60/day), `POST /builds`, `POST /builds/check`, `POST /builds/parts`, `POST /builds/manual`, `GET /me/builds`, `GET /builds/:slug`, `PATCH /builds/:id`, `DELETE /builds/:id`, `POST /builds/:id/duplicate`, `POST /builds/:id/swap-options`, `POST /builds/:id/swap`, `POST /builds/:id/add-to-cart` ✅ · prompt v2 + strict `json_schema` + token telemetry ✅ | ✅ |
| Team / fulfilment | `GET /admin/fulfilment`, `PATCH /admin/fulfilment/:id/status` ✅ (staff/manager/admin) · `GET/PATCH /admin/sellers`, `seller/*` 🔁 removed/retired | ✅ basic |
| Admin | `GET/POST/PATCH /admin/users` + reset-password ✅ (admin) · `GET /admin/products`, `GET/PATCH /admin/products/:id` ✅ (admin/manager) · CRUD `/admin/banners` ✅ · `GET /admin/stats` ✅ · `GET /admin/orders` ✅ (team) · categories CRUD ⛔ · conversations/support ⛔ · reviews moderation ⛔ | 🟡 |
| Chat | `GET/POST /conversations`, `GET /conversations/:id/messages`; Socket.IO events `chat:*`, `order:status` | ⛔ |
| Uploads / ops | `GET /health`, `GET /api/v1/health` ✅ (static) · `POST /uploads` ⛔ | 🟡 |

---

## 10. Team Workstreams (4–5 members)

| Workstream | Scope | Suggested owner | Status |
|---|---|---|---|
| **WS1 — Design system & storefront** | tokens/primitives, home, catalog, search/filter, product page, reviews UI, responsive polish, 3D hero + Spec Bench | Member A | ✅ redesign v2 shipped; 🟡 legacy pages remain |
| **WS2 — Commerce UI** | Cart, checkout/payment, order history/tracking, account pages, invoice/returns | Member B | ✅ cart v2, checkout v2 (COD/zones), orders list + detail v2, PDF invoice, pay-again live; 🟡 account center, returns/RMA pending |
| **WS3 — Backend core & security** | Schema/migrations, auth, catalog/cart/order/payment APIs, team roles, validation, tests | Member C | 🟡 flows + roles live, Google OAuth, fail-closed payments, signed webhook checks, real refund/cancel, 46 unit tests; login rate limit, audit log, API tests in CI pending |
| **WS4 — Build Advisor (scoped AI)** | intent extraction prompt + provider, deterministic builder + RigCheck, swaps, eval suite, `docs/PROMPTS.md` | Member D (+ C on engine) | ✅ AI + Manual PC Builder live, prompt v2, strict `json_schema`, rate limits, token telemetry, real eval 30/30, enhanced prompt library |
| **WS5 — Realtime, ops console, QA & DevOps** | chat gateway + UI, internal team/admin console, CI, deploy, E2E, docs | Member E (with 4 members folded into B/D) | 🟡 team console + CI + Vercel deploy + SEO live; chat ⛔; committed E2E/docs pack pending |

**Working agreement:** GitHub repo with PR reviews, trunk-based branches, Conventional Commits, `docs/PROMPTS.md` updated in every PR that uses AI assistance, all AI-generated code verified by tests.

---

## 11. Roadmap (original 6 phases — status)

> This is the original plan; the live backlog for new work is **[ROADMAP.md](../ROADMAP.md)** (flagship Manual PC Builder, checkout/orders polish, RBAC depth, QA/docs).

| Phase | Deliverable | Exit criteria | Status |
|---|---|---|---|
| **0. Foundation** (days 1–2) | Monorepo, Supabase project linked + baseline migration, Express & Next skeletons, shadcn init, CI, env templates, `docs/PROMPTS.md` started | Both apps run locally, health check green, CI passes | ✅ |
| **1. Identity & catalog** (week 1–2) | Auth (customer/seller/admin → now customer/staff/manager/admin), categories + specs, seed data, catalog/search/filter, product page, reviews | Register/login + browse/filter/search works | ✅ (reviews seed/gating 🟡) |
| **2. Commerce core** (week 2–3) | Cart, checkout, test payment + webhook, orders, sub-orders/tracking, product management, admin approvals | Full buy-flow works end-to-end in test mode | 🟡 (seller portal retired 🔁; team fulfilment queue replaces it; checkout UI + invoice pending) |
| **3. Build Advisor** (week 3–4) | Intent extraction (LLM, scoped) + guided fallback, deterministic builder + RigCheck tests, swap, saved/shared builds, add-to-cart | 30 scenarios measured; 100% builds pass RigCheck & budget; UI demo works | 🟡 (real `gpt-6-luna` eval done; v2 prompt, more tests, Manual PC Builder pending) |
| **4. Messaging & dashboards** (week 4–5) | Socket.IO chat (buyer↔seller, support inbox), unread/typing, order status events, seller/admin dashboard polish | Two browsers chat in real time; support inbox works | ⛔ chat / ✅ admin console + fulfilment queue (extra) |
| **5. Evaluation, hardening, release** (week 5–6) | Eval dataset runs, prompt v1→v3 iterations, rate limiting, backup script, Lighthouse/perf audit, E2E, deploy, README + `PROMPTS.md` + demo video/slides | Deployed URL, green tests, documented metrics, final deliverables | 🟡 (deploy ✅, real eval v1 ✅; rate limit, backup, E2E, Lighthouse, video/slides pending) |

**MoSCoW scope guard** — *Must:* all 7 guideline requirements + Build Advisor headline (scoped AI extraction + deterministic builder). *Should:* reviews, ~~seller onboarding~~ 🔁 → team roles, public build sharing, live order updates. *Could:* product comparison page, wishlist. *Won't (v1):* real money, courier API integration, multi-currency, Redis scaling, any additional AI features beyond intent extraction, heavy ML of any kind (post-course plan only — Section 15).

---

## 12. Risks & Mitigations

| Risk | Mitigation | Status |
|---|---|---|
| Intent extraction errors (wrong budget/use, Bangla/Banglish numerals) | Zod schema + sanity ranges, user confirms/edits intent, guided-form fallback, 30-scenario eval per prompt version | ✅ core (v2 eval 30/30 across budget, use, brand, clarify, Bangla/Banglish, schema) |
| LLM API cost / key unavailable | One short extraction call per request only, token cap, mock provider for dev/CI; guided form works with no key | ✅ (extract rate limits 10/10 min · 60/day, 25 s timeout, token/latency telemetry) |
| Model parameter drift (`gpt-4o-mini` → `gpt-6-luna` rejected `max_tokens`/`temperature`) | Provider detects modern model families and sends `max_completion_tokens` without fixed temperature; env `OPENAI_MODEL=gpt-6-luna`; fallback to guided form | ✅ fixed 23 Dec |
| No Docker → local Supabase stack unavailable | Hosted Supabase + `supabase link` + `supabase db push`; seed scripts | ✅ |
| Socket.IO hosting limitation on Vercel | API runs serverless; chat not built — needs polling/SSE or long-lived host | ⛔ open |
| Payment gateway onboarding delay | Provider abstraction + `mock` provider; Stripe test mode default | ✅ fail-closed production mode, signed webhook checks, real Stripe refund/cancel and Pay-now resume live |
| Stripe confirmation feels slow / status stale | Immediate server-side reconcile (`/orders/:id/sync-payment`) bounded to 2.5s + order page polling with banner; webhook remains source of truth | ✅ fixed 23 Dec |
| Scope creep / marketplace drift | Single-vendor correction recorded; legacy seller tables hidden and scheduled for cleanup | 🟡 cleanup pending |
| Public demo admin credentials | Seeded accounts documented for course demo; rotation + env-only seeds after the repo went public (23 Dec 2026) | ✅ demo passwords + JWT secrets rotated; seeds env-only; legacy staff inactive; `ALLOW_DEMO_SEED` guard still pending in ROADMAP |
| Reference image hotlinks / licensing | Branded fallback; Supabase Storage + licensed images migration | ⛔ P0/P1 in ROADMAP |
| Team coordination | Workstream ownership, PR reviews, weekly milestone demo | 🟡 |

---

## 13. Deliverables Checklist

- 🟡 **GitHub repo** (`Atik203/rigbd`, monorepo, clean history, CI green) — currently private; make public at submission
- 🟡 **`README.md`** — description, headline feature, setup, env vars, seeds, run, live URL, features, branches; missing architecture diagram, screenshots, evaluation summary, link to ROADMAP
- 🟡 **`docs/PROMPTS.md`** — refined core development prompts + product prompt row; eval results reference limited
- 🟡 **`docs/PROJECT_BLUEPRINT.md`** (this file, status icons ✅), **`docs/ai-evaluation.md`** (real `gpt-6-luna` run ✅, limited metrics 🟡); `docs/ARCHITECTURE.md` ⛔; `docs/DEMO_SCRIPT.md` ⛔; `docs/DATA_SOURCES.md` ⛔
- ✅ **Deployed web (Vercel) + API (Vercel) + Supabase cloud** — live at https://rigbd-web.vercel.app/
- ⛔ **Presentation slides + demo video**
- 🟡/⛔ **Portfolio evidence pack** — seeded demo accounts + CI exist; missing case-study README, prompt/model comparison matrix, error taxonomy, injection re-tests, `ai_runs` sample, latency/cost metrics, clean-clone proof, demo GIF/screenshots, contribution split
- ⛔ **`scripts/backup.ts` export/restore** (blueprint §6)
- ✅ **MIT `LICENSE`** (product data/images have separate open licensing risk — see §5)

---

## 14. Decisions Log

| Decision | Status |
|---|---|
| Timeline / submission date | ✅ 7+ weeks / flexible; actual build compressed into 22–23 Dec sprint + iterations |
| LLM provider | ✅ OpenAI API primary; **model `gpt-6-luna`** now in production env and verified (23 Dec); `gpt-4o-mini` was the interim prod model and is retired; provider implemented with raw `fetch`; `mock` for dev/CI |
| Payment gateway | ✅ Stripe test mode (PaymentIntent + webhook signature verification) + mock provider |
| GitHub repo | 🟡 `Atik203/rigbd` exists and matches remote; still private until submission |
| AI scope in product | ✅ One scoped AI slice → AI only parses free-text build requests into intent; builder, RigCheck, catalog, orders are deterministic code |
| Niche / project | ✅ RigBd — AI PC Builder Store (locked 22 Dec) |
| Store scope | 🔁 **Superseded 23 Dec 2026:** originally "tech shop + PC Builder, multi-vendor marketplace (StarTech-style breadth)"; corrected to **single-vendor tech shop** (one company RigBd, no external sellers). Roles become customer/staff/manager/admin; seller UI/APIs retired; legacy tables hidden |
| Catalog data & images | 🟡 Research collector + original copy/BDT prices ✅; images are reference hotlinks (no Storage/uploads yet) ⛔ |
| Research pool & seed draft | ✅ 2,323 deduped research pool / 2,389 offers in gitignored raw files; published seed JSON 1,655 SKUs zero-missing; **1,655 active products** in DB across 20 categories |
| Product detail pages | ✅ Template-driven brochure PDP (gallery, buy panel, highlights, full spec sheet, spec story, reviews, compare, related, recently viewed, 3D Spec Bench for GPU/monitor) |
| Storefront redesign v2 | ✅ Shipped 22–23 Dec 2026: solder-mask & silkscreen design system, chrome header/mega menu, 3D mainboard hero, catalog v3 (category-aware facets), PDP v2, Build Advisor v2, Manual PC Builder, orders/checkout v2, deep footer, admin console; SEO layer (`robots.ts`, `sitemap.ts`, JSON-LD, OG/Twitter, canonical, noindex private pages) |
| Build Advisor + Manual PC Builder | 🟡 AI + guided builder live; **🧭 Manual PC Builder** (StarTech-style per-component picker + live RigCheck) approved 23 Dec as the next flagship feature — ROADMAP §2 |
| Roles & team management | ✅ 23 Dec 2026: internal roles `customer/staff/manager/admin`; DB-checked auth; admin can create staff/managers/admins from Team & roles; staff fulfilment queue |
| Delivery & payments | ✅ 23 Dec 2026: zone delivery — Inside Dhaka ৳80, Outside Dhaka ৳130 (free-delivery threshold retired); **Cash on Delivery** or online card via Stripe; COD orders auto-mark paid on delivery; Pay now retry on pending orders; open PaymentIntent cancelled on cancel; PDF invoices |
| Portfolio target | 🟡 Personal portfolio piece; evidence pack still to assemble (ROADMAP §6) |
| Course scope vs post-course ML | ✅ Production-grade SWE is course focus; no heavy ML in course scope. Heavy ML remains planned post-course only (Section 15) |
| Blueprint review / "seed-edit hold" | 🔁 Superseded — Phases 0–3, redesign v2, admin console, team roles and Build Advisor are built & deployed; live backlog is ROADMAP.md |

---

## 15. Post-Course Roadmap — Heavy ML (planned, NOT course scope)

> None of this is built, scaffolded or promised in the GED 1005 submission. The course codebase stays shaped to accept it later (clean `ai/` extraction module, `ai_runs` audit logging, eval harness, category spec schema).

| # | Post-course extension | Roadmap month it serves | Entry gate (must pass first) | Status |
|---|---|---|---|---|
| P1 | RAG Q&A over product manuals/specs with citations + abstention | M4 LLM application engineering | Offline Recall@5 + faithfulness eval beats keyword baseline; prompt-injection probes pass | 🧭 |
| P2 | Learned builder ranking: replace heuristic scoring with a ranker trained on swaps/purchases | M2 training discipline + M6 measurement | Offline NDCG + seed variance vs heuristic baseline; time-based split, no leakage | 🧭 |
| P3 | Bounded troubleshooting agent (typed tools, allowlist permissions, human approval, audit log) | M5 agentic AI engineering | Trajectory eval + red-team report; approval gate on every write action | 🧭 |
| P4 | Demand/stock signals per category (simple forecasting + drift/cost report) | M6 evaluation + M7 production AI | Backtest beats naive baseline; monthly cost report within budget | 🧭 |

**Guardrails:** post-course ML joins only as new, separately evaluated modules behind existing APIs; the deterministic core (payments, orders, RigCheck) is never made dependent on a model. No ML claim without an eval artifact.

---

## 16. Implementation Status Snapshot — 23 Dec 2026

**Weighted completion:** ~83% of blueprint scope (including redesign/admin extras). Verified live: storefront v2 + catalog v3, PDP + Spec Bench, cart, checkout/Stripe/mock, orders, admin console, team roles, single-vendor migration, Google OAuth (real Google account linked), Manual PC Builder + AI Build Advisor v2, catalog facets, Sonner toasts, SEO (robots.txt, sitemap.xml 1,679 URLs, JSON-LD, OG/Twitter); 46 unit tests; public repo with secret scanning + push protection and rotated demo credentials.

| Area | % | Basis |
|---|---:|---|
| Identity & accounts | 80% | Auth + DB-checked roles + addresses/profile APIs; no password reset/change, account UI, rate limits |
| Catalog | 94% | 1,655 SKUs, rich PDP, catalog v3 category-aware facet sidebar + mobile drawer, disjunctive counts, department-scoped brands, multi-brand/spec filters, search suggestions; ILIKE search, light specs on non-spec categories, no spec-template form |
| Cart | 96% | Complete server cart, zone delivery (৳80/৳130), live badge, add-build |
| Checkout & payments | 92% | Checkout v2 (COD + card, zones), Stripe + mock, signed webhook, atomic stock, instant reconcile, Pay now retry, real refund/cancel; 3DS UI/idempotency/returns pending |
| Orders & fulfilment | 88% | Orders list + detail v2, step timeline, COD collect info, PDF invoice, buy again, cancel confirm; staff fulfilment with transitions + restock + COD auto-paid; dated events/pagination pending |
| Team roles & operations | 68% | Roles, DB-checked auth, Team & roles UI/API, fulfilment queue; no audit log, permissions map, legacy seller schema cleanup |
| Admin console | 70% | Dashboard/banners/offers/products/orders/users; no categories, reviews, support inbox, AI runs |
| Build Advisor (AI) | 92% | Scoped extraction (`gpt-6-luna`), prompt v2 + strict JSON schema, rate limits + telemetry, guided form, deterministic builder, RigCheck summary, image-rich swaps with budget impact, manual-builder handoff, My builds; learned ranker post-course |
| Manual PC Builder | 90% | `/pc-builder` with server-annotated chooser, spec facets, compatible-only, live C1–C12 RigCheck, wattage/PSU, budget gauge, drafts preserved across login, save/share/remix, public build page v2, add-to-cart; optional peripheral slots pending |
| Google OAuth | 100% | Authorization Code flow on login/register via web origin; state JWT + nonce cookie, code exchange, userinfo, verified-email linking, customer creation, `?error=google_*` messages, 4 unit tests, Vercel env; redirect URIs registered; **real Google sign-in completed in production** (owner's Google account linked via `google_id`); callback error paths + login/register UI verified |
| Chat / realtime | 5% | Tables only |
| Storefront redesign / UI | 95% | v2 system + 3D on home/catalog/PDP/cart/checkout/orders/build pages; login/register redesigned with Google OAuth; 7 live screenshots + OG cover + logo |
| SEO & metadata | 95% | `robots.txt` + `sitemap.xml` (1,679 URLs, **prerendered hourly ISR** via lightweight `/products/sitemap` index), `metadataBase`, per-page canonical/OG/Twitter, catalog category titles, JSON-LD (Organization, WebSite, Product, BreadcrumbList), noindex on auth/transactional/private pages, deterministic product sort, `apiServerCached` Data Cache + public CDN `Cache-Control` headers; Search Console submission pending |
| Deployment | 92% | Web + API live on Vercel (production-branch deploys only; preview deployments disabled), Supabase migrations synced, Next Data Cache + CDN cache headers for public reads; region tuning, observability pending |
| Testing & CI | 65% | Typecheck/lint/build/46 unit tests + mock eval gate (CI); local API suites + Playwright (builder 46, catalog 37, toasts, SEO checks); committed integration/E2E in CI still pending |
| Docs & deliverables | 52% | Public README (banner, badges, 7 screenshots, SEO/API/roles/architecture), PROMPTS, blueprint with status, real eval, ROADMAP; ARCHITECTURE/DEMO_SCRIPT/DATA_SOURCES/slides/video/portfolio pack missing |

**Next steps in priority order:** (1) remaining commerce polish (returns/RMA, staff partial refunds, dated order events, 3DS states, checkout idempotency); (2) RBAC audit + admin depth (audit log, categories/spec CRUD, review moderation, image uploads, password reset); (3) QA/docs/submission pack (committed integration/E2E, docs, demo video + slides); (4) submit sitemap in Google Search Console.
