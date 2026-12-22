-- Single-vendor scope (23 Dec 2026): RigBd is one store like StarTech, not a
-- multi-vendor marketplace. Internal team roles replace external seller
-- accounts. Legacy `sellers` rows remain temporarily as hidden fulfilment
-- groups; seller-facing pages/APIs are removed from the app.
--
-- Roles after this migration:
--   customer — shoppers
--   staff    — fulfilment & day-to-day operations
--   manager  — catalog, merchandising, offers and operations
--   admin    — everything, including creating team accounts

alter table public.users drop constraint if exists users_role_check;

update public.users
set role = 'staff'
where role = 'seller';

alter table public.users
add constraint users_role_check check (role in ('customer', 'staff', 'manager', 'admin'));
