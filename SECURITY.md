# Security Policy

## Supported versions

RigBd is pre-release. Only the `main` branch (latest commit) receives security
fixes until a tagged release exists.

| Version | Supported |
|---|---|
| main (unreleased) | ✅ |
| older commits | ❌ |

## Reporting a vulnerability

Please report vulnerabilities privately — do **not** open a public issue:

- Preferred: GitHub → **Security** tab → **Report a vulnerability**
  (private vulnerability reporting for this repository).

Include: affected component/endpoint, reproduction steps, impact, and any
suggested fix. We aim to acknowledge within a few days (course/portfolio
project — best effort, no SLA).

## Handling secrets

- Never commit `.env.local`, API keys, database passwords, or tokens.
  `.env.example` contains placeholders only.
- If a secret is ever committed or exposed: rotate it immediately
  (Supabase keys/password, OpenAI key, Stripe keys, JWT secrets), purge it
  from git history, and note the rotation in `docs/PROMPTS.md`.
- The database uses Row Level Security with no public policies; the API
  (service role / direct Postgres connection) is the only data door.
  Payments run in Stripe **test mode** until a production launch decision.
