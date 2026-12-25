-- Layanan pelanggan (CS) Stadione, 25 Des 2026. BELUM diterapkan ke produksi.
-- Database dipakai bersama Beautifio, jadi semua nama diawali "stadione_cs_" supaya tidak bentrok.
-- Backend-only (pola yang sama dengan tabel Merch): RLS aktif, hak anon/authenticated dicabut,
-- semua akses lewat API server yang memeriksa siapa boleh melihat apa.
-- Tidak mengubah tabel yang sudah ada.
begin;

create table if not exists public.stadione_cs_conversations (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('venue','merch','umum')),
  topic text not null check (topic in (
    'booking_bayar','booking_jadwal','booking_batal','booking_bentrok','venue_komplain','member','akademi',
    'merch_status','merch_terlambat','merch_cacat','merch_refund','merch_desain','umum_akun','umum_lainnya')),
  -- Terkait pesanan mana (supaya pelanggan tidak perlu menjelaskan ulang).
  ref_type text check (ref_type in ('booking','merch_order')),
  ref_id uuid,
  venue_id uuid references public.venues(id) on delete set null,
  vendor_id uuid references public.merch_vendors(id) on delete set null,
  subject text not null check (char_length(subject) between 3 and 140),
  status text not null default 'open' check (status in ('open','waiting_customer','resolved')),
  -- true untuk topik bermasalah; dibaca halaman "Kendala" tiap workspace.
  is_problem boolean not null default false,
  assigned_to uuid references auth.users(id) on delete set null,
  first_response_due_at timestamptz not null,
  first_responded_at timestamptz,
  last_message_at timestamptz not null default now(),
  last_sender_role text not null default 'customer' check (last_sender_role in ('customer','staff','bot')),
  resolved_at timestamptz,
  csat smallint check (csat between 1 and 5),
  created_at timestamptz not null default now(),
  check ((ref_type is null) = (ref_id is null))
);
create index if not exists stadione_cs_conv_requester on public.stadione_cs_conversations(requester_id, last_message_at desc);
create index if not exists stadione_cs_conv_venue on public.stadione_cs_conversations(venue_id, status) where venue_id is not null;
create index if not exists stadione_cs_conv_vendor on public.stadione_cs_conversations(vendor_id, status) where vendor_id is not null;
create index if not exists stadione_cs_conv_open on public.stadione_cs_conversations(status, first_response_due_at) where status <> 'resolved';
-- Satu percakapan terbuka per pesanan dan topik: pelanggan melanjutkan, bukan membuat ulang.
create unique index if not exists stadione_cs_conv_one_open
  on public.stadione_cs_conversations(requester_id, ref_type, ref_id, topic)
  where status <> 'resolved' and ref_id is not null;

create table if not exists public.stadione_cs_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.stadione_cs_conversations(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  sender_role text not null check (sender_role in ('customer','staff','bot')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists stadione_cs_msg_conv on public.stadione_cs_messages(conversation_id, created_at);

alter table public.stadione_cs_conversations enable row level security;
alter table public.stadione_cs_messages enable row level security;
revoke all on public.stadione_cs_conversations, public.stadione_cs_messages from public, anon, authenticated;
grant select, insert, update, delete on public.stadione_cs_conversations, public.stadione_cs_messages to service_role;

commit;
