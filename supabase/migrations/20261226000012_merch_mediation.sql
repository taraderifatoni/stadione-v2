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
  outcome text check (outcome in ('partner_fault','buyer_fault','no_issue')),
  outcome_note text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists merch_mediations_one_open on public.merch_mediations(order_id) where status in ('requested','scheduled');

alter table public.merch_mediations enable row level security;
revoke all on public.merch_mediations from public, anon, authenticated, service_role;
grant select, insert, update on public.merch_mediations to service_role;

-- Cetak ulang gratis bila mediasi memutuskan kesalahan ada di mitra. Pembeli tidak membayar; mitra menanggung biayanya.
-- Pencairan pesanan asli ditahan sampai cetak ulang diterima pembeli.
create table if not exists public.merch_reprints (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.merch_orders(id) on delete cascade,
  mediation_id uuid references public.merch_mediations(id) on delete set null,
  vendor_id uuid not null references public.merch_vendors(id) on delete restrict,
  status text not null default 'requested' check (status in ('requested','making','shipped','delivered')),
  note text not null default '',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists merch_reprints_one_open on public.merch_reprints(order_id) where status <> 'delivered';
alter table public.merch_reprints enable row level security;
revoke all on public.merch_reprints from public, anon, authenticated, service_role;
grant select, insert, update on public.merch_reprints to service_role;
