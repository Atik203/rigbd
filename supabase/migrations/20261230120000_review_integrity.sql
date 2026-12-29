-- Review integrity (30 Dec 2026)
-- One review per customer per product. The API also requires a delivered,
-- non-refunded order item for the product (verified-purchase gate); this
-- index closes the race between two simultaneous submissions and keeps the
-- rating aggregates trustworthy. Safe to re-run.

create unique index if not exists reviews_product_user_uidx
  on public.reviews (product_id, user_id);
