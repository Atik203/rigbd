-- Zone-based delivery + Cash on Delivery (23 Dec 2026).
-- Inside Dhaka: ৳80 · Outside Dhaka: ৳130 (no free-delivery threshold).
-- payment_method 'cod' orders are created unpaid with payment_provider 'cod'
-- and are marked paid when the fulfilment status reaches delivered.

alter table public.orders
  add column if not exists delivery_zone text not null default 'inside_dhaka',
  add column if not exists payment_method text not null default 'online';

alter table public.orders drop constraint if exists orders_delivery_zone_check;
alter table public.orders
  add constraint orders_delivery_zone_check check (delivery_zone in ('inside_dhaka', 'outside_dhaka'));

alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders
  add constraint orders_payment_method_check check (payment_method in ('online', 'cod'));
