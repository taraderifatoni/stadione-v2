-- Mediasi pesanan: pembeli memilih jam, admin menempelkan tautan rapat, dikirim lewat email.
-- Aditif: tabel baru saja.
create table if not exists public.merch_mediations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.merch_orders(id) on delete cascade,
  opened_by uuid not null,
  reason text not null check (char_length(reason) between 1 and 120),
  detail text not null default '' check (char_length(detail) <= 1000),
  preferred_at timestamptz not null,
  status text not null default 'requested' check (status in ('requested','scheduled','done','cancelled')),
  meeting_url text,
  scheduled_by uuid,
  scheduled_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists merch_mediations_one_open on public.merch_mediations(order_id) where status in ('requested','scheduled');

alter table public.merch_mediations enable row level security;
revoke all on public.merch_mediations from public, anon, authenticated, service_role;
grant select, insert, update on public.merch_mediations to service_role;
