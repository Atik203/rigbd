-- Manual PC Builder + Build Advisor v2 groundwork.
-- Additive migration: build source/pin columns, and per-user AI telemetry for rate limits.

alter table public.builds
  add column if not exists source text not null default 'ai'
    check (source in ('ai', 'guided', 'manual'));

alter table public.builds
  add column if not exists pinned_product_id uuid references public.products (id) on delete set null;

create index if not exists builds_user_created_idx on public.builds (user_id, created_at desc);

alter table public.ai_runs
  add column if not exists user_id uuid references public.users (id) on delete set null;

create index if not exists ai_runs_user_created_idx on public.ai_runs (user_id, created_at desc);
