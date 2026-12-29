# RigBd — Data Sources & Data Policy

> How the RigBd catalog was collected, verified and curated; what is used with
> permission and what is not; and how to refresh it.

## 1. Policy in one paragraph

RigBd collects **facts** — product names, brands, specs, prices, category
information — from public product listings, politely (rate-limited, respecting
robots) and only to describe real products accurately. RigBd does **not**
republish retailer marketing copy or present third-party images as its own.
Descriptions are rewritten; images are reference hotlinks for development and
must be replaced with licensed assets in Supabase Storage before any commercial
launch. Product names and brands belong to their owners; RigBd is an
independent academic/portfolio project and is not affiliated with or endorsed
by any brand or retailer. The MIT license covers RigBd's own code and text, not
third-party data or assets.

## 2. Provenance in numbers

| Stage | Count | Where |
|---|---:|---|
| Deduped research candidates | 2,323 | research pipeline (`scripts/research/`, raw pool gitignored) |
| Eligible for published catalog | 2,194 | `research/SEED_CATALOG_V3.md` |
| Published with zero missing required specs | 1,660 | `research/raw/seed_catalog_v3.json` |
| Excluded for incomplete specs | 534 | listed in `research/SEED_CATALOG_V3.md` |
| Active products after curation fixes | **1,655** | 5 bad-price rows deactivated, 1 price repaired |
| Departments | 20 | `categories` table + `research/SEED_CATALOG_V3.md` |
| Launch offers | 12 | seeded from original catalog price via `seed:merch` |

The published catalog covers 20 departments, including keyboards (216), mice
(201), monitors (152), headsets (139), RAM (110), laptops (104), coolers (83),
cases (82), motherboards (80), PSUs (74), speakers (74), processors (69),
gamepads (65), storage (59), earbuds (56), mousepads (30), graphics cards (23),
microphones (22), IEMs (11) and smartwatches (10). Full counts and excluded
examples are in [`research/SEED_CATALOG_V3.md`](../research/SEED_CATALOG_V3.md);
curation notes are in `research/SEED_CURATION.md` and the review files under
`research/`.

## 3. How specs were verified (no-gap rule)

Every published product has `missing_fields = []` for its category's required
specs, verified after this sequence:

1. **Retailer detail tables** (up to 120 rows per product) extracted as
   structured key/value fields.
2. **Deterministic rules** normalise units and derive obvious values (e.g.
   wattage, capacity, socket) without guessing.
3. **Web-verified fills** for gaps found in the rules pass.
4. **Full-text deep mining** of the remaining product copy for leftover fields.
5. **Quality gates:** rows with unstable prices or parse artefacts were
   deactivated (5) or repaired (1) before reaching 1,655 active SKUs; 190
   previously incomplete products were recovered by deep-fill rounds.

Rules for future additions:

- Never invent a spec value. If it cannot be verified, leave the product
  excluded or the field flagged.
- Category spec templates live on `categories.spec_schema`; the builder, RigCheck
  and facets read from them. Keep schema keys consistent with RigCheck inputs
  (socket, RAM type, form factor, TDP, clearance, wattage, capacity, etc.).
- Do not copy marketing paragraphs. RigBd descriptions are rewritten from
  factual spec points (see `apps/api/src/seed/clean-descriptions.ts`).

## 4. Prices, offers and stock

- `products.price` is the current price; `compare_at_price` is shown only while
  a deal is live and `deal_ends_at` is null or in the future. Expired deals hide
  the compare price in every API query.
- Launch offers (12 products) were seeded from the original catalog price with
  an end date; `seed:merch` is idempotent.
- Stock is server-authoritative and decremented atomically at checkout. Demo
  stock values are seeded for the course build and are not live warehouse
  quantities.
- Prices change on source sites; re-imports and spot checks are manual today.
  Price snapshots and price history are a roadmap item.

## 5. Images and licensing

| State | Count |
|---|---:|
| Products hotlinking external reference images | 1,610 |
| Products with images stored in Supabase Storage | 0 |
| Products missing images | 45 |

- The web app renders a branded fallback on 403/404; social cards always use
  RigBd's own `og-cover.jpg` / `logo.png`.
- Before any commercial launch, replace reference hotlinks with licensed or
  owned images uploaded to the Supabase Storage bucket `product-images`
  (planned `POST /uploads` with MIME/size/count validation for staff, managers
  and admins). Record the licence and attribution for each asset here when
  that happens.
- Do not commit downloaded third-party images to the repository.

## 6. Personal data

- RigBd stores only what an account and order need: name, email, phone,
  delivery addresses, order history, and (for Google sign-ups) a `google_id`.
- Data lives in hosted Supabase Postgres with RLS enabled and no public
  policies; only the Express API queries it. Uploads are not yet implemented in
  Supabase Storage.
- No third-party analytics or advertising scripts are installed. Stripe handles
  card data (test mode currently); RigBd never stores card numbers.
- Secrets (DB URL/password, JWT secrets, OAuth/Stripe/OpenAI keys, demo
  account passwords) live only in `.env.local` and Vercel env. `.env.example`
  contains placeholders.
- To request data removal or report a data issue, open a private report per
  [`SECURITY.md`](../SECURITY.md).

## 7. Reproducing or refreshing the data

```bash
# hosted Supabase only; apply migrations first (see README)
$env:ALLOW_DEMO_SEED='true'; pnpm seed      # idempotent catalog + demo accounts from DEMO_* env
pnpm --filter @rigbd/api seed:merch         # banners and offers
$env:ALLOW_DEMO_SEED='true'; pnpm --filter @rigbd/api seed:team   # manager and staff demo accounts
```

(bash: prefix the guarded commands with `ALLOW_DEMO_SEED=true`.)

- `seed` and `seed:team` refuse to run unless `ALLOW_DEMO_SEED=true` is set
  explicitly for that command, and without `DEMO_*_PASSWORD` values; they lock
  legacy `seller1..4` accounts inactive with random passwords.
- The catalog seed reads `research/raw/seed_catalog_v3.json`; research scripts
  in `scripts/research/` document collection and curation and are not used at
  runtime.
- Research documents (`research/REVIEW*.md`, `SEED_CATALOG_V2.md`) are
  historical snapshots of the pipeline and are kept for traceability.

## 8. Open items

- Replace 1,610 hotlinked images with licensed assets in Supabase Storage and
  record attribution here.
- Add price/stock snapshots and a documented re-import runbook with freshness
  dates.
- Optionally publish a compact attribution table (brand → source note) once
  licensed imagery is in place.
