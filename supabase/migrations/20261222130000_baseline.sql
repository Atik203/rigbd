-- RigBd baseline schema (Phase 0). Mirrors docs/PROJECT_BLUEPRINT.md §8.
-- RLS enabled on all tables with no public policies: the Express API
-- (service_role / direct Postgres via DATABASE_URL) is the only door.

create extension if not exists pg_trgm;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  phone text,
  password_hash text not null,
  role text not null default 'customer' check (role in ('customer', 'seller', 'admin')),
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  label text,
  full_name text not null,
  phone text not null,
  street text not null,
  city text not null,
  district text,
  postal_code text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_user_id_idx on public.addresses (user_id);

create table public.sellers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users (id) on delete cascade,
  shop_name text not null,
  slug text not null unique,
  description text,
  logo_url text,
  phone text,
  location text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  icon text,
  spec_schema jsonb not null default '{}'::jsonb,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete restrict,
  name text not null,
  slug text not null unique,
  brand text,
  description text,
  price numeric(12, 2) not null check (price >= 0),
  compare_at_price numeric(12, 2) check (compare_at_price is null or compare_at_price >= 0),
  stock int not null default 0 check (stock >= 0),
  image_urls text[] not null default '{}',
  specs jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  rating_avg numeric(3, 2) not null default 0,
  rating_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_category_id_idx on public.products (category_id);
create index products_seller_id_idx on public.products (seller_id);
create index products_price_idx on public.products (price);
create index products_visible_idx on public.products (is_active, approval_status);
create index products_specs_gin_idx on public.products using gin (specs);
create index products_name_trgm_idx on public.products using gin (name gin_trgm_ops);
create index products_brand_trgm_idx on public.products using gin (brand gin_trgm_ops);

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  quantity int not null default 1 check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null references public.users (id) on delete restrict,
  shipping_address jsonb not null default '{}'::jsonb,
  subtotal numeric(12, 2) not null default 0,
  delivery_fee numeric(12, 2) not null default 0,
  total numeric(12, 2) not null default 0,
  payment_provider text,
  payment_ref text,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid', 'failed', 'refunded')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_user_created_idx on public.orders (user_id, created_at desc);

create table public.sub_orders (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  seller_id uuid not null references public.sellers (id) on delete restrict,
  status text not null default 'placed' check (status in ('placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled')),
  tracking_code text,
  courier text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, seller_id)
);
create index sub_orders_seller_status_idx on public.sub_orders (seller_id, status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  sub_order_id uuid not null references public.sub_orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  seller_id uuid not null references public.sellers (id) on delete restrict,
  name_snapshot text not null,
  image_snapshot text,
  price_snapshot numeric(12, 2) not null,
  specs_snapshot jsonb not null default '{}'::jsonb,
  quantity int not null check (quantity > 0),
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  order_item_id uuid references public.order_items (id) on delete set null,
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);
create index reviews_product_id_idx on public.reviews (product_id);

create table public.builds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  public_slug text unique,
  title text,
  prompt_text text,
  intent jsonb,
  rationale text,
  warnings jsonb not null default '[]'::jsonb,
  total_price numeric(12, 2) not null default 0,
  model text,
  prompt_version text,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index builds_user_id_idx on public.builds (user_id);

create table public.build_items (
  id uuid primary key default gen_random_uuid(),
  build_id uuid not null references public.builds (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete restrict,
  product_id uuid not null references public.products (id) on delete restrict,
  price_snapshot numeric(12, 2) not null,
  reason text
);
create index build_items_build_id_idx on public.build_items (build_id);

create table public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  build_id uuid references public.builds (id) on delete set null,
  stage text not null default 'intent_extraction',
  model text,
  prompt_version text,
  raw_output jsonb,
  validation_errors jsonb,
  schema_ok boolean,
  latency_ms int,
  token_usage jsonb,
  created_at timestamptz not null default now()
);
create index ai_runs_build_id_idx on public.ai_runs (build_id);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('seller', 'support')),
  buyer_id uuid not null references public.users (id) on delete cascade,
  seller_id uuid references public.sellers (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  subject text,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index conversations_buyer_id_idx on public.conversations (buyer_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.users (id) on delete cascade,
  body text not null,
  attachment_url text,
  created_at timestamptz not null default now()
);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at);

create table public.message_reads (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create trigger users_set_updated_at before update on public.users
  for each row execute function public.set_updated_at();
create trigger sellers_set_updated_at before update on public.sellers
  for each row execute function public.set_updated_at();
create trigger categories_set_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger cart_items_set_updated_at before update on public.cart_items
  for each row execute function public.set_updated_at();
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();
create trigger sub_orders_set_updated_at before update on public.sub_orders
  for each row execute function public.set_updated_at();
create trigger builds_set_updated_at before update on public.builds
  for each row execute function public.set_updated_at();

alter table public.users enable row level security;
alter table public.addresses enable row level security;
alter table public.sellers enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.sub_orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reviews enable row level security;
alter table public.builds enable row level security;
alter table public.build_items enable row level security;
alter table public.ai_runs enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_reads enable row level security;
