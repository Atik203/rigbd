-- Wave 2A (30 Dec 2026): commerce reliability + RMA/refunds
--   order_events      dated per-order history (customer-visible + internal notes)
--   orders.idempotency_key  one order per (user, key) — safe double-submit
--   return_requests   customer return requests with staff workflow
--   refunds           full/partial refund ledger (Stripe or manual/COD)
--   webhook_events    processed Stripe event ids (dedupe)
-- All tables enable RLS with no public policies; only the API (service role) reads/writes.

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  type text not null,
  message text not null,
  visibility text not null default 'customer' check (visibility in ('customer', 'internal')),
  actor_id uuid references public.users (id) on delete set null,
  actor_role text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_created_idx on public.order_events (order_id, created_at);
alter table public.order_events enable row level security;

alter table public.orders add column if not exists idempotency_key text;
create unique index if not exists orders_user_idempotency_uidx
  on public.orders (user_id, idempotency_key) where idempotency_key is not null;

create table if not exists public.return_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  quantity int not null check (quantity > 0),
  reason text not null,
  status text not null default 'requested'
    check (status in ('requested', 'approved', 'rejected', 'received', 'refunded', 'cancelled')),
  staff_note text,
  refund_amount numeric(12, 2),
  resolved_by uuid references public.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists return_requests_order_idx on public.return_requests (order_id, created_at desc);
create index if not exists return_requests_status_idx on public.return_requests (status, created_at desc);
-- One open request per order item; after it is closed/refunded a new request can be made for any remaining quantity.
create unique index if not exists return_requests_one_open_uidx
  on public.return_requests (order_item_id) where status in ('requested', 'approved', 'received');
alter table public.return_requests enable row level security;

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  order_item_id uuid references public.order_items (id) on delete set null,
  return_request_id uuid references public.return_requests (id) on delete set null,
  amount numeric(12, 2) not null check (amount > 0),
  reason text,
  provider text not null check (provider in ('stripe', 'cod_manual', 'mock')),
  provider_refund_id text,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists refunds_order_idx on public.refunds (order_id, created_at desc);
create index if not exists refunds_return_idx on public.refunds (return_request_id);
alter table public.refunds enable row level security;

create table if not exists public.webhook_events (
  event_id text primary key,
  provider text not null default 'stripe',
  type text,
  processed_at timestamptz not null default now()
);
alter table public.webhook_events enable row level security;
