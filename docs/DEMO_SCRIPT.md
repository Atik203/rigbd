# RigBd — 3-Minute Demo Script

> For GED 1005 (AI Literacy & Prompt Engineering) and portfolio walkthroughs.
> Target: **3 minutes**, with a 5-minute extension and Q&A notes below.
> Live: <https://rigbd-web.vercel.app/> · Demo account passwords live only in
> your local `.env.local` (never shown on screen).

## Before you present

- [ ] Open tabs: `/` (home), `/catalog?category=ram`, `/build-advisor`,
      `/build/falcon-rtx-gaming-build-127ba2` (known-good shared build),
      `/pc-builder`, `/cart`, `/admin/orders`.
- [ ] Sign in as `customer@rigbd.demo` in the main window (for checkout/save).
      Keep a private window ready for `staff@rigbd.demo` or `admin@rigbd.demo`.
- [ ] Check `/api/v1/health` returns `ok: true`; confirm API and web are on the
      latest `production` commit.
- [ ] Pre-place one unpaid online order or use Cash on Delivery so the order
      timeline and invoice PDF are quick to show.
- [ ] Zoom browser to 100%; keep the screen on 1280 px width. Disable
      notifications. Have the Bangla prompt text ready to copy if you type
      slowly.

## Timed script

| Time | Screen | Say / do |
|---|---|---|
| **0:00–0:15** | Home (`/`) | “RigBd is a single-vendor tech store and custom PC builder for Bangladesh. Shoppers can build a PC in plain language — Bangla, Banglish or English — or pick every part themselves. Both paths share one deterministic compatibility engine called RigCheck.” |
| **0:15–0:35** | Home → catalog | Scroll the merchandised home briefly (live offers, 20 departments, 3D board). Open **Catalog → Memory (RAM)**. “The catalog has 1,655 real products across 20 departments, and every filter is department-aware.” Tick **DDR5** and a capacity option: point out live counts and chips, brands list limited to RAM brands, URL updates (shareable state). Mention the same drawer works at 375 px. |
| **0:35–1:25** | `/build-advisor` | “AI is used for exactly one job — turning messy text into structured intent. It never chooses parts or sets prices.” Enter the Bangla prompt (below) and submit. **0:55** — show extracted budget, use, brand, confidence, missing fields; edit nothing or adjust budget; confirm. **1:05** — show deterministic build sheet, total, RigCheck report (pass/fail with fixes). **1:15** — show one swap suggestion with image, price delta and budget impact; open **My builds** briefly, then **Add all to cart**. |
| **1:25–2:10** | `/pc-builder` | “Prefer full control? Here is the Manual PC Builder.” Pick a processor from the chooser: point out category spec facets, search, **Compatible only** on by default, and server annotations (“Why it fits” / blocked reason). Add board, RAM, etc.; use **Add another memory kit** / **Add another storage drive** to show extra RAM/storage cards (RigCheck checks every kit's memory type and counts M.2 slots/SATA ports). Show the **live C1–C12 RigCheck panel**, estimated load watts, PSU target and budget gauge. Save a build, copy the public link, mention **Remix** on `/build/[slug]` and visitor "add all to cart". Return to cart. |
| **2:10–2:40** | `/cart` → `/checkout` → order | Show Inside/Outside Dhaka zone toggle (**৳80 / ৳130**), **Cash on Delivery** vs **Pay online (Stripe)**. Place a COD order (or open a prepared order). On the order page: step timeline, COD summary, **Invoice PDF** download. Mention Pay-now retry for unpaid online orders and that cancelled orders never show “Confirming payment”. |
| **2:40–3:00** | `/admin/orders` (staff/admin) | “Operations is single-vendor too.” Show the staff fulfilment queue and valid next transitions (tracking required to ship, COD auto-paid on delivery). Flash the admin team page (`/admin/users`). Close on the engineering numbers: **46 tests**, **30/30 real-model eval**, **Google OAuth**, **SEO 27/27**, **security 15/15**, **cache 19/19**; CI green; only `production` deploys. |

**Bangla prompt to paste**

```text
গেমিং এর জন্য ১.৫ লাখ টাকার পিসি বানিয়ে দাও, NVIDIA কার্ড চাই
```

(Meaning: build a gaming PC for ৳1.5 lakh with an NVIDIA card.)

## 5-minute extension (if asked for more)

- **Google OAuth:** open `/login`, point to **Continue with Google**; explain the
  Authorization Code flow through the web origin (first-party cookie), verified
  email linking and customer creation.
- **Shared build page:** `/build/falcon-rtx-gaming-build-127ba2` — full build
  sheet, RigCheck report, visitor remix.
- **PDP Spec Bench:** open a GPU or monitor product; show the 3D schematic and
  fit / PSU / PPI meters driven by real specs.
- **Admin depth:** `/admin` dashboard, banners, offers, product approval.
- **Engineering behind it:** architecture doc (`docs/ARCHITECTURE.md`) —
  Express API as the only DB door, Stripe webhook verification, fail-closed
  provider, cache layers (Next Data Cache + Vercel CDN), static hourly-ISR
  sitemap (1,679 URLs).

## Q&A notes

- **What does the AI actually do?** Extracts intent JSON only (budget, use,
  brands, form factor, notes, confidence, missing fields) with prompt v2 and
  strict JSON schema. Part selection, compatibility, pricing and stock are
  deterministic code.
- **How was the prompt tested?** 30 scenarios on `gpt-6-luna`: budget 100%
  (28/28), primary use 100% (29/29), brand P/R/F1 100%, clarification 100%,
  Bangla/Banglish 100%, schema 100%; p50 1,548 ms. See
  `docs/ai-evaluation.md`; mock eval gate runs in CI.
- **What is RigCheck?** Structured pass/fail/pending/info checks C1–C12 across
  socket, memory type, form factor, GPU and cooler clearance, PSU wattage and
  form factor, storage interface, required parts, stock and budget.
- **What about payments?** Stripe test mode with real PaymentIntents, signed
  webhooks, reconcile/polling, real test refunds and cancellation; Cash on
  Delivery uses the same order pipeline.
- **Is this production-ready?** It is a course/portfolio build with real
  deployment and checks, but some gaps remain by design: returns/RMA, audit
  log, messaging, licensed product images (currently reference hotlinks) — see
  `ROADMAP.md`.

## Fallbacks if something is slow

- **AI slow or quota-limited:** open the prepared public build page
  `/build/falcon-rtx-gaming-build-127ba2`, then hand off to `/pc-builder` to
  show live RigCheck and manual selection. Never type secrets or switch to mock
  providers in a live demo.
- **Stripe not returning quickly:** use Cash on Delivery for the checkout flow
  and mention Pay-now + reconcile for online orders.
- **Network issue:** screenshots live in `docs/screenshots/`; architecture and
  evaluation docs carry the evidence.
