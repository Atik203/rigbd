-- Manual PC Builder: multiple RAM kits / storage drives per build (30 Dec 2026).
-- build_items keeps one row per selected part; `position` preserves order within
-- a category (0 = primary slot, 1..3 = additional kits/drives). Existing rows
-- default to 0, so single-part builds and AI builds are unchanged.

alter table public.build_items
  add column if not exists position int not null default 0;

create index if not exists build_items_build_position_idx
  on public.build_items (build_id, position);
