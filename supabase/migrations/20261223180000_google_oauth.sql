-- Google OAuth sign-in / registration support.
-- Users created through Google have no local password; google_id links the account.

alter table public.users alter column password_hash drop not null;

alter table public.users add column if not exists google_id text;

create unique index if not exists users_google_id_key on public.users (google_id) where google_id is not null;
