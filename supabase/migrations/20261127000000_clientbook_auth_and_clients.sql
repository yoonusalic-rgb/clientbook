-- =====================================================================
-- ClientBook: profiles + per-user clients with Row Level Security
-- Run once in: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe to re-run (idempotent).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Shared helper: keep updated_at current
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. profiles  (one row per auth user; NO password column, ever.
--    Passwords live only, hashed, inside Supabase Auth.)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  full_name        text not null default '' check (char_length(full_name) <= 100),
  place            text not null default '' check (char_length(place) <= 100),
  whatsapp_number  text not null default '' check (char_length(whatsapp_number) <= 25),
  email            text not null default '' check (char_length(email) <= 254),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Automatic profile creation when someone registers.
-- Reads the details sent by the app in signUp({ options: { data } }).
-- Never blocks registration: a bad/missing value becomes '' and
-- the app repairs it on first login (see ensureProfile in the app).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, place, whatsapp_number, email)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100),
    left(coalesce(new.raw_user_meta_data ->> 'place', ''), 100),
    left(coalesce(new.raw_user_meta_data ->> 'whatsapp_number', ''), 25),
    left(coalesce(new.email, ''), 254)
  )
  on conflict (id) do nothing;          -- prevents duplicate profiles
  return new;
exception when others then
  raise warning 'handle_new_user failed for %: %', new.id, sqlerrm;
  return new;                           -- never block sign-up
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.email in step with auth.users.email (after the user
-- confirms an email change through Supabase's verification flow).
create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = left(coalesce(new.email, ''), 254) where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.sync_profile_email();

-- Back-fill profiles for any users created before this migration.
insert into public.profiles (id, full_name, place, whatsapp_number, email)
select u.id,
       left(coalesce(u.raw_user_meta_data ->> 'full_name', ''), 100),
       left(coalesce(u.raw_user_meta_data ->> 'place', ''), 100),
       left(coalesce(u.raw_user_meta_data ->> 'whatsapp_number', ''), 25),
       left(coalesce(u.email, ''), 254)
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 2. clients  (the existing ClientBook record, plus ownership)
--    Primary key is (user_id, id): ids come from the app (UUIDs, or ids
--    from older local data) and only need to be unique per user. That
--    also makes re-importing the same local data idempotent.
-- ---------------------------------------------------------------------
create table if not exists public.clients (
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id             text not null check (char_length(id) between 1 and 64),
  name           text not null default '' check (char_length(name) <= 200),
  phone          text not null default '' check (char_length(phone) <= 40),
  company        text not null default '' check (char_length(company) <= 200),
  service        text not null default '' check (char_length(service) <= 200),
  instagram      text not null default '' check (char_length(instagram) <= 100),
  notes          text not null default '' check (char_length(notes) <= 10000),
  discussed      text not null default '' check (char_length(discussed) <= 10000),
  next_step      text not null default '' check (char_length(next_step) <= 10000),
  agenda         text not null default '' check (char_length(agenda) <= 10000),
  status         text not null default 'lead' check (status in ('lead','contacted','proposal','active','lost')),
  follow_up      text not null default '' check (follow_up = '' or follow_up ~ '^\d{4}-\d{2}-\d{2}$'),
  follow_up_time text not null default '' check (follow_up_time = '' or follow_up_time ~ '^\d{2}:\d{2}$'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (user_id, id),
  check (name <> '' or phone <> '')
);

create index if not exists clients_user_followup_idx on public.clients (user_id, follow_up);
create index if not exists clients_user_updated_idx  on public.clients (user_id, updated_at desc);

-- Ownership can never be re-assigned, whatever the request says.
create or replace function public.clients_lock_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'client ownership cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists clients_lock_owner on public.clients;
create trigger clients_lock_owner
  before update on public.clients
  for each row execute function public.clients_lock_owner();

-- ---------------------------------------------------------------------
-- 3. Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.clients  enable row level security;
alter table public.clients  force row level security;

-- Privileges: nothing for the anonymous role; signed-in users only what they need.
revoke all on public.profiles from anon, authenticated;
revoke all on public.clients  from anon, authenticated;

grant select, insert on public.profiles to authenticated;
-- Users may edit only these columns (not id, email, created_at).
grant update (full_name, place, whatsapp_number) on public.profiles to authenticated;

grant select, insert, update, delete on public.clients to authenticated;

-- profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- Fallback insert (the trigger normally creates it). Email must match the signed-in account.
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()) and email = coalesce((select auth.jwt() ->> 'email'), ''));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
-- No delete policy: profiles are removed only when the auth user is deleted (cascade).

-- clients policies
drop policy if exists "clients_select_own" on public.clients;
create policy "clients_select_own" on public.clients
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "clients_insert_own" on public.clients;
create policy "clients_insert_own" on public.clients
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "clients_update_own" on public.clients;
create policy "clients_update_own" on public.clients
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "clients_delete_own" on public.clients;
create policy "clients_delete_own" on public.clients
  for delete to authenticated using (user_id = (select auth.uid()));

-- Trigger functions must not be callable by API users.
revoke execute on function public.handle_new_user()      from public, anon, authenticated;
revoke execute on function public.sync_profile_email()   from public, anon, authenticated;
revoke execute on function public.clients_lock_owner()   from public, anon, authenticated;
