-- Profil pribadi pengguna (tanggal lahir, jenis kelamin, domisili).
-- Sengaja BUKAN di auth.users.user_metadata: metadata ikut masuk ke JWT dan bisa ditulis klien.
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  birth_date date check (birth_date is null or (birth_date <= current_date and birth_date >= date '1900-01-01')),
  gender text check (gender is null or gender in ('male','female','undisclosed')),
  province_code text check (province_code is null or province_code ~ '^[0-9]{2}$'),
  province text,
  city text,
  onboarded_at timestamptz,
  onboarding_skipped boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

create policy user_profiles_select_own on public.user_profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy user_profiles_insert_own on public.user_profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy user_profiles_update_own on public.user_profiles
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.user_profiles_touch() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;

create trigger user_profiles_touch before update on public.user_profiles
  for each row execute function public.user_profiles_touch();
