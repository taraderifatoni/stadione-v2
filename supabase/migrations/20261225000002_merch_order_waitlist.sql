-- Daftar "kabari saya" untuk desain studio baru yang pemesanannya belum dibuka.
-- Hanya menambah satu tabel. Hanya dibaca dan ditulis server.
-- Jalankan setelah 20261225000001 dan SEBELUM kode studio baru dirilis.
begin;

create table if not exists public.merch_order_waitlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  design_id uuid not null references public.merch_designs(id) on delete cascade,
  qty int not null check (qty between 1 and 10000),
  roster jsonb not null default '[]'::jsonb
    check (jsonb_typeof(roster) = 'array' and pg_column_size(roster) <= 32768),
  province_code text check (province_code is null or province_code ~ '^[0-9]{2}$'),
  city text check (city is null or char_length(city) between 2 and 80),
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, design_id)
);
create index if not exists merch_order_waitlist_pending
  on public.merch_order_waitlist(created_at) where notified_at is null;

alter table public.merch_order_waitlist enable row level security;
revoke all on public.merch_order_waitlist from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.merch_order_waitlist to service_role;

commit;
