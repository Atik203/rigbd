-- Merchandising: admin-managed storefront banners + time-boxed product deals.
-- Banners drive the home hero carousel, promo slots and the top strip.
-- Product deals reuse products.price (sale price) + products.compare_at_price
-- (regular price), with an optional expiry so expired offers stop displaying.

create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  key text unique,
  placement text not null default 'home_hero' check (placement in ('home_hero', 'home_promo', 'top_strip')),
  badge text,
  title text not null,
  subtitle text,
  image_url text,
  cta_label text,
  cta_href text,
  secondary_cta_label text,
  secondary_cta_href text,
  theme text not null default 'board' check (theme in ('board', 'copper', 'silkscreen', 'ink')),
  sort_order int not null default 0,
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists banners_active_idx on public.banners (placement, is_active, sort_order);

drop trigger if exists banners_set_updated_at on public.banners;
create trigger banners_set_updated_at before update on public.banners
  for each row execute function public.set_updated_at();

alter table public.banners enable row level security;

alter table public.products add column if not exists deal_ends_at timestamptz;

create index if not exists products_deal_idx on public.products (deal_ends_at)
  where compare_at_price is not null;
