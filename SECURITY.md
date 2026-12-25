# Security Policy

## Supported versions

RigBd is pre-release (`0.9.x`). Security fixes land on `production` and `main`; older commits are not supported.

| Version | Supported |
|---|---|
| `production` / `main` (latest) | ✅ |
| older commits / forks | ❌ |

## Reporting a vulnerability

Please report vulnerabilities privately — **do not open a public issue**.

- Preferred: GitHub → **Security** tab → **Report a vulnerability** (private vulnerability reporting).
- Include: affected component or endpoint, reproduction steps, impact, and any suggested fix.

This is a course/portfolio project, so responses are best-effort with no formal SLA. Please avoid privacy violations and service disruption while testing:

- Use your own local test accounts, the seeded demo accounts (passwords live only in gitignored `.env.local`, never in the repo) and **Stripe test mode**; never use real card numbers or another person's account.
- Do not run automated scanners or load tests against the live deployment.
- Never include secrets, tokens, personal data or full `.env` files in reports.

## Security model (summary)

- **Data access** — Postgres has Row Level Security enabled with no public policies; only the Express API reaches the database. Inputs are validated with Zod, and every authenticated request reloads `role` and `is_active` from the database.
- **Payments** — Stripe webhooks are signature-verified and cross-checked against the order reference, amount and currency. Payment mode fails closed in production (`PAYMENT_PROVIDER=stripe`); the mock provider is only for explicit local/CI use.
- **AI boundary** — the model returns structured intent only. Part selection, pricing, stock and compatibility are deterministic code paths.
- **Public repository & supply chain** — secret scanning + push protection, Dependabot alerts + automated security updates and private vulnerability reporting are enabled on GitHub. Production demo credentials and JWT secrets were rotated after the repository went public; seed scripts read passwords from the environment and legacy `seller1..4` staff accounts are inactive.

## Handling secrets

- Never commit `.env.local`, API keys, database passwords or tokens. `.env.example` contains local demo placeholders only.
- If a secret is ever committed or exposed: rotate it immediately (Supabase keys/password, OpenAI key, Stripe keys, JWT secrets), purge it from git history, and record the rotation in `docs/PROMPTS.md`.
- Seeded demo credentials were rotated in production after the repository went public (23 Dec 2026), together with `JWT_SECRET` / `JWT_REFRESH_SECRET`; legacy seller accounts are deactivated. Seed scripts read `DEMO_*_PASSWORD` from the environment and refuse missing or placeholder values. Never reintroduce hardcoded credentials into seeds, docs or `.env.example`.
