-- Chat pesanan antara pembeli dan mitra, lewat Stadione saja.
-- Isi yang tersimpan sudah disamarkan (nomor HP, email, tautan); aslinya hanya untuk admin sebagai catatan.
-- Aditif: tabel baru, tidak mengubah data lama.
create table if not exists public.merch_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.merch_orders(id) on delete cascade,
  sender_id uuid not null,
  sender_role text not null check (sender_role in ('buyer','partner','admin')),
  body text not null check (char_length(body) between 1 and 1000),
  raw_body text,
  masked boolean not null default false,
  mask_kinds text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists merch_messages_order_idx on public.merch_messages(order_id, created_at);

alter table public.merch_messages enable row level security;
revoke all on public.merch_messages from public, anon, authenticated, service_role;
grant select, insert on public.merch_messages to service_role;
