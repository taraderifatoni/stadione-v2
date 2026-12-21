-- Stadione Merch — platform schema (additive only, no existing table altered except merch_orders created in 001).
-- Apply after 20261220000001_merch_orders.sql and 20261220000002_merch_quotes.sql.
-- All tables are backend-only: RLS enabled, privileges revoked from anon/authenticated/public.
begin;

-- ---------------------------------------------------------------------------
-- Extend merch_orders with merchandising columns (001 contracts untouched)
-- ---------------------------------------------------------------------------
alter table public.merch_orders
  add column if not exists kind text not null default 'single',
  add column if not exists design_id uuid,
  add column if not exists design_revision int,
  add column if not exists team_id uuid,
  add column if not exists subtotal_idr bigint,
  add column if not exists shipping_idr bigint,
  add column if not exists discount_idr bigint not null default 0,
  add column if not exists sponsor_idr bigint not null default 0,
  add column if not exists refunded_idr bigint not null default 0,
  add column if not exists currency text not null default 'IDR',
  add column if not exists ship_name text,
  add column if not exists ship_phone text,
  add column if not exists ship_address text,
  add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table public.merch_orders add constraint merch_orders_kind_chk
    check (kind in ('single','team','store'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.merch_orders add constraint merch_orders_refunded_chk
    check (refunded_idr between 0 and total_idr);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.merch_orders add constraint merch_orders_currency_chk
    check (currency = 'IDR');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Identity, roles, audit
-- ---------------------------------------------------------------------------
create table if not exists public.merch_vendors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,48}$'),
  name text not null check (char_length(name) between 2 and 120),
  city text not null default '',
  contact_email text not null default '',
  status text not null default 'draft' check (status in ('draft','pending','verified','suspended','rejected')),
  capacity_per_day int not null default 0 check (capacity_per_day between 0 and 100000),
  lead_days int not null default 14 check (lead_days between 1 and 120),
  rating numeric(3,2) not null default 0 check (rating between 0 and 5),
  qc_pass_rate numeric(5,2) not null default 0 check (qc_pass_rate between 0 and 100),
  payout_bank_masked text not null default '',
  verified_at timestamptz,
  verified_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.merch_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('buyer','vendor_owner','vendor_operator','vendor_finance','admin','auditor','creator','sponsor','store_owner')),
  vendor_id uuid references public.merch_vendors(id) on delete cascade,
  granted_by uuid,
  created_at timestamptz not null default now(),
  check ((role in ('vendor_owner','vendor_operator','vendor_finance')) = (vendor_id is not null))
);
create unique index if not exists merch_roles_unique on public.merch_roles
  (user_id, role, coalesce(vendor_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table if not exists public.merch_audit (
  id bigserial primary key,
  actor_id uuid,
  actor_role text not null default 'system',
  action text not null,
  entity text not null,
  entity_id text not null default '',
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists merch_audit_entity on public.merch_audit(entity, entity_id, created_at desc);

create table if not exists public.merch_idempotency (
  key text primary key,
  user_id uuid not null,
  route text not null,
  response jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.merch_rate_hits (
  key text not null,
  at timestamptz not null default now()
);
create index if not exists merch_rate_hits_key_at on public.merch_rate_hits(key, at desc);

-- ---------------------------------------------------------------------------
-- Vendor services, tiers, shipping, slots metadata
-- ---------------------------------------------------------------------------
create table if not exists public.merch_vendor_services (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.merch_vendors(id) on delete cascade,
  category text not null,
  sku text not null check (sku ~ '^[A-Z0-9][A-Z0-9-]{2,31}$'),
  unit_idr int not null check (unit_idr between 1000 and 100000000),
  moq int not null default 1 check (moq between 1 and 10000),
  tiers jsonb not null default '[]'::jsonb,
  lead_days int not null default 14 check (lead_days between 1 and 120),
  size_chart jsonb not null default '{}'::jsonb,
  production_profile jsonb not null default '{}'::jsonb,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (vendor_id, category, sku),
  check (jsonb_typeof(tiers) = 'array')
);
create index if not exists merch_vendor_services_cat on public.merch_vendor_services(category, active);

alter table public.merch_slots
  add column if not exists service_id uuid references public.merch_vendor_services(id) on delete cascade,
  add column if not exists label text not null default '';

create table if not exists public.merch_shipping_rates (
  id uuid primary key default gen_random_uuid(),
  zone text not null check (zone in ('DIY','Jateng','Jabodetabek','Jawa','Bali','Sumatera','Kalimantan','Sulawesi','MalukuPapua')),
  carrier text not null,
  service text not null,
  base_idr int not null check (base_idr between 0 and 10000000),
  per_unit_idr int not null default 0 check (per_unit_idr between 0 and 1000000),
  etd_min_days int not null check (etd_min_days between 1 and 60),
  etd_max_days int not null check (etd_max_days between etd_min_days and 90),
  active boolean not null default true,
  unique (zone, carrier, service)
);

create table if not exists public.merch_vendor_offers (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.merch_vendors(id) on delete cascade,
  product text not null,
  qty int not null check (qty between 1 and 10000),
  unit_idr int not null check (unit_idr > 0),
  lead_days int not null check (lead_days between 1 and 120),
  valid_until timestamptz not null,
  note text not null default '' check (char_length(note) <= 300),
  status text not null default 'open' check (status in ('open','accepted','expired','withdrawn')),
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists merch_vendor_offers_vendor on public.merch_vendor_offers(vendor_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Private assets, designs, revisions
-- ---------------------------------------------------------------------------
create table if not exists public.merch_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'logo_original' check (kind in ('logo_original','logo_preview','proof_image')),
  filename text not null default '',
  mime text not null check (mime in ('image/png','image/jpeg','image/webp')),
  bytes bytea not null check (octet_length(bytes) between 1 and 5242880),
  byte_size int not null check (byte_size between 1 and 5242880),
  width int, height int,
  checksum text not null check (checksum ~ '^[a-f0-9]{64}$'),
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (owner_id, checksum, kind)
);

create table if not exists public.merch_designs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Desain tanpa nama' check (char_length(name) between 1 and 80),
  product text not null,
  template int not null check (template between 0 and 29),
  colors text[] not null check (array_length(colors,1) = 3),
  logo_asset_id uuid references public.merch_assets(id) on delete set null,
  font int not null default 0 check (font between 0 and 3),
  collar text not null default 'Bulat' check (collar in ('Bulat','V','Polo')),
  sleeve text not null default 'Pendek' check (sleeve in ('Pendek','Panjang','Singlet')),
  name_text text not null default '' check (char_length(name_text) <= 16),
  number_text text not null default '' check (number_text = '' or number_text ~ '^[0-9]{1,3}$'),
  position int not null default 0 check (position between 0 and 2),
  base_design_id uuid references public.merch_designs(id) on delete set null,
  variant_label text not null default '' check (char_length(variant_label) <= 24),
  revision int not null default 1 check (revision between 1 and 100000),
  status text not null default 'draft' check (status in ('draft','saved','submitted','approved','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists merch_designs_owner on public.merch_designs(owner_id, updated_at desc);

create table if not exists public.merch_design_revisions (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.merch_designs(id) on delete cascade,
  revision int not null check (revision > 0),
  spec jsonb not null check (jsonb_typeof(spec) = 'object'),
  checksum text not null check (checksum ~ '^[a-f0-9]{64}$'),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (design_id, revision)
);

create table if not exists public.merch_vendor_meshes (
  vendor_id uuid not null references public.merch_vendors(id) on delete cascade,
  category text not null,
  template int not null check (template between 0 and 29),
  uv_version text not null,
  mesh jsonb not null check (jsonb_typeof(mesh) = 'object'),
  approved boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (vendor_id, category, template, uv_version)
);

-- ---------------------------------------------------------------------------
-- Teams + invites
-- ---------------------------------------------------------------------------
create table if not exists public.merch_teams (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  design_id uuid references public.merch_designs(id) on delete set null,
  name text not null default 'Tim tanpa nama' check (char_length(name) between 1 and 80),
  product text not null,
  template int not null check (template between 0 and 29),
  colors text[] not null check (array_length(colors,1) = 3),
  font int not null default 0 check (font between 0 and 3),
  collar text not null default 'Bulat',
  sleeve text not null default 'Pendek',
  target_qty int not null check (target_qty between 1 and 10000),
  payer_mode text not null default 'Ketua' check (payer_mode in ('Ketua','Anggota','Sponsor')),
  locked boolean not null default false,
  invite_token_hash text unique check (invite_token_hash ~ '^[a-f0-9]{64}$'),
  token_expires_at timestamptz,
  token_revoked_at timestamptz,
  approval_hash text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists merch_teams_owner on public.merch_teams(owner_id, created_at desc);

create table if not exists public.merch_team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.merch_teams(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null check (display_name ~ '^[A-Za-z][A-Za-z .''-]{1,11}$'),
  number text check (number is null or number ~ '^[1-9][0-9]?$'),
  size text not null check (size in ('XS','S','M','L','XL','2XL','3XL','Satu ukuran')),
  qty int not null check (qty between 1 and 5),
  paid boolean not null default false,
  joined_at timestamptz not null default now(),
  unique (team_id, display_name)
);
create unique index if not exists merch_team_members_number_unique
  on public.merch_team_members(team_id, number) where number is not null;

-- ---------------------------------------------------------------------------
-- Server-side quotes
-- ---------------------------------------------------------------------------
create table if not exists public.merch_quotes (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'single' check (kind in ('single','team','store')),
  design_id uuid references public.merch_designs(id) on delete set null,
  design_revision int not null default 1,
  team_id uuid references public.merch_teams(id) on delete set null,
  service_id uuid references public.merch_vendor_services(id) on delete set null,
  slot_id uuid not null references public.merch_slots(id) on delete restrict,
  shipping_rate_id uuid references public.merch_shipping_rates(id) on delete set null,
  qty int not null check (qty between 1 and 10000),
  unit_idr int not null check (unit_idr between 1 and 100000000),
  subtotal_idr bigint not null check (subtotal_idr > 0),
  shipping_idr bigint not null default 0 check (shipping_idr >= 0),
  discount_idr bigint not null default 0 check (discount_idr >= 0),
  sponsor_idr bigint not null default 0 check (sponsor_idr >= 0),
  total_idr bigint not null check (total_idr between 1 and 9007199254740991),
  parts jsonb not null default '[]'::jsonb check (jsonb_typeof(parts) = 'array'),
  spec jsonb not null check (jsonb_typeof(spec) = 'object'),
  spec_hash text not null check (spec_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'open' check (status in ('open','consumed','expired')),
  expires_at timestamptz not null,
  order_id uuid references public.merch_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  check (total_idr = subtotal_idr - discount_idr + shipping_idr),
  check (discount_idr < subtotal_idr),
  check (sponsor_idr < total_idr)
);

-- ---------------------------------------------------------------------------
-- Split billing parts + ledger + refunds + payouts
-- ---------------------------------------------------------------------------
create table if not exists public.merch_order_parts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.merch_orders(id) on delete cascade,
  part_key text not null check (char_length(part_key) between 1 and 80),
  payer_label text not null default '',
  amount_idr bigint not null check (amount_idr > 0),
  payer_user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','paid','waived')),
  invoice text unique check (invoice is null or invoice ~ '^SM-[A-F0-9]{24}$'),
  checkout_url text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_id, part_key),
  check (status <> 'paid' or paid_at is not null)
);

create table if not exists public.merch_ledger (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.merch_orders(id) on delete restrict,
  entry_kind text not null check (entry_kind in ('payment','sponsor','refund','commission','royalty','payout','adjustment')),
  direction text not null check (direction in ('in','out')),
  amount_idr bigint not null check (amount_idr > 0),
  provider_ref text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (order_id, entry_kind, provider_ref)
);

create table if not exists public.merch_refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.merch_orders(id) on delete restrict,
  amount_idr bigint not null check (amount_idr > 0),
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'requested' check (status in ('requested','approved','rejected','processed')),
  requested_by uuid not null,
  decided_by uuid,
  decision_note text not null default '',
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  processed_at timestamptz
);

create table if not exists public.merch_payouts (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.merch_vendors(id) on delete restrict,
  order_id uuid not null unique references public.merch_orders(id) on delete restrict,
  gross_idr bigint not null check (gross_idr > 0),
  commission_idr bigint not null default 0 check (commission_idr >= 0),
  amount_idr bigint not null check (amount_idr > 0),
  status text not null default 'pending' check (status in ('pending','held','paid','cancelled')),
  hold_reason text not null default '',
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check (amount_idr = gross_idr - commission_idr)
);

create table if not exists public.merch_commissions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.merch_orders(id) on delete restrict,
  kind text not null check (kind in ('platform_commission','creator_royalty')),
  base_idr bigint not null check (base_idr > 0),
  rate_pct numeric(5,2) not null check (rate_pct between 0 and 100),
  amount_idr bigint not null check (amount_idr >= 0),
  beneficiary_id uuid,
  created_at timestamptz not null default now(),
  unique (order_id, kind)
);

-- ---------------------------------------------------------------------------
-- Fulfillment, QC, disputes
-- ---------------------------------------------------------------------------
create table if not exists public.merch_fulfillments (
  order_id uuid primary key references public.merch_orders(id) on delete cascade,
  vendor_id uuid not null references public.merch_vendors(id) on delete restrict,
  production_state text not null default 'accepted' check (production_state in ('accepted','in_production','qc','qc_failed','shipped','delivered')),
  proof_asset_id uuid references public.merch_assets(id) on delete set null,
  proof_approved_at timestamptz,
  proof_approved_by uuid,
  carrier text not null default '',
  tracking_no text not null default '',
  shipped_at timestamptz,
  delivered_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.merch_qc_checks (
  order_id uuid not null references public.merch_fulfillments(order_id) on delete cascade,
  check_key text not null check (check_key in ('qty_size','name_number','logo_color_stitch')),
  passed boolean not null default false,
  note text not null default '',
  checked_by uuid,
  checked_at timestamptz,
  primary key (order_id, check_key)
);

create table if not exists public.merch_fulfillment_events (
  id bigserial primary key,
  order_id uuid not null references public.merch_orders(id) on delete cascade,
  from_state text,
  to_state text not null,
  actor_id uuid,
  actor_role text not null default 'system',
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.merch_production_packets (
  order_id uuid primary key references public.merch_orders(id) on delete cascade,
  checksum text not null check (checksum ~ '^[a-f0-9]{64}$'),
  spec jsonb not null check (jsonb_typeof(spec) = 'object'),
  csv text not null,
  blocked_reason text not null default '',
  generated_by uuid,
  generated_at timestamptz not null default now()
);

create table if not exists public.merch_disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.merch_orders(id) on delete restrict,
  opened_by uuid not null,
  reason text not null check (reason in ('Ukuran tidak sesuai','Salah cetak','Terlambat','Barang rusak','Lainnya')),
  detail text not null default '' check (char_length(detail) <= 1000),
  status text not null default 'open' check (status in ('open','resolved','rejected')),
  resolution text not null default '',
  resolved_by uuid,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index if not exists merch_disputes_one_open on public.merch_disputes(order_id) where status = 'open';

-- ---------------------------------------------------------------------------
-- Creators, sponsors, official stores
-- ---------------------------------------------------------------------------
create table if not exists public.merch_design_licenses (
  design_id uuid primary key references public.merch_designs(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  royalty_pct numeric(5,2) not null default 5 check (royalty_pct between 0 and 25),
  rights_attested boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  note text not null default '',
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.merch_sponsors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  org_name text not null check (char_length(org_name) between 2 and 120),
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','suspended')),
  created_at timestamptz not null default now()
);

create table if not exists public.merch_sponsor_proposals (
  id uuid primary key default gen_random_uuid(),
  sponsor_id uuid not null references public.merch_sponsors(id) on delete cascade,
  order_id uuid references public.merch_orders(id) on delete set null,
  team_id uuid references public.merch_teams(id) on delete set null,
  placement text not null check (placement in ('Dada','Punggung','Depan','Samping')),
  subsidy_idr bigint not null check (subsidy_idr between 50000 and 50000000),
  status text not null default 'submitted' check (status in ('submitted','approved','rejected')),
  note text not null default '',
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.merch_stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  team_id uuid references public.merch_teams(id) on delete set null,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,48}$'),
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '' check (char_length(description) <= 400),
  published boolean not null default false,
  moderation text not null default 'draft' check (moderation in ('draft','pending','approved','rejected')),
  margin_pct numeric(5,2) not null default 20 check (margin_pct between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.merch_store_products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.merch_stores(id) on delete cascade,
  design_id uuid not null references public.merch_designs(id) on delete restrict,
  base_cost_idr bigint not null check (base_cost_idr > 0),
  price_idr bigint not null check (price_idr >= base_cost_idr),
  stock int not null default 0 check (stock >= 0),
  preorder boolean not null default true,
  active boolean not null default true,
  moderation text not null default 'pending' check (moderation in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  unique (store_id, design_id)
);

-- ---------------------------------------------------------------------------
-- Reconciler queue
-- ---------------------------------------------------------------------------
create table if not exists public.merch_reconcile_queue (
  invoice text primary key check (invoice ~ '^SM-[A-F0-9]{24}$'),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text not null default '',
  status text not null default 'open' check (status in ('open','done','manual')),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Privileges: backend only
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'merch_vendors','merch_roles','merch_audit','merch_idempotency','merch_rate_hits',
    'merch_vendor_services','merch_shipping_rates','merch_vendor_offers','merch_assets','merch_designs',
    'merch_design_revisions','merch_vendor_meshes','merch_teams','merch_team_members',
    'merch_quotes','merch_order_parts','merch_ledger','merch_refunds','merch_payouts',
    'merch_commissions','merch_fulfillments','merch_qc_checks','merch_fulfillment_events',
    'merch_production_packets','merch_disputes','merch_design_licenses','merch_sponsors',
    'merch_sponsor_proposals','merch_stores','merch_store_products','merch_reconcile_queue'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
grant usage, select on sequence public.merch_audit_id_seq, public.merch_fulfillment_events_id_seq to service_role;

-- 001 granted only narrow column updates on merch_orders to service_role; widen for backend management.
grant update on public.merch_orders to service_role;
grant insert, update, delete on public.merch_order_parts, public.merch_events to service_role;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------
create or replace function public.merch_audit_write(p_actor uuid, p_role text, p_action text, p_entity text, p_entity_id text, p_detail jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.merch_audit(actor_id, actor_role, action, entity, entity_id, detail)
  values (p_actor, coalesce(nullif(p_role,''),'system'), p_action, p_entity, coalesce(p_entity_id,''), coalesce(p_detail,'{}'::jsonb));
$$;

-- Retention: operational limiter/idempotency rows and old audit rows are bounded.
create or replace function public.merch_retention_purge(p_days int default 90)
returns int language plpgsql security definer set search_path = '' as $$
declare n int := 0; m int := 0;
begin
  delete from public.merch_rate_hits where at < now() - interval '1 day';
  get diagnostics n = row_count;
  delete from public.merch_idempotency where created_at < now() - make_interval(days => greatest(1, least(p_days, 365)));
  get diagnostics m = row_count;
  delete from public.merch_audit where created_at < now() - make_interval(days => greatest(180, least(p_days, 1825)));
  return n + m;
end $$;

-- Sliding window limiter; advisory lock per key keeps it race-safe.
create or replace function public.merch_rate_allow(p_key text, p_limit int, p_window_secs int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare hits int;
begin
  if p_key is null or p_limit < 1 or p_window_secs < 1 then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('merch_rl:'||p_key, 0));
  delete from public.merch_rate_hits where key = p_key and at < clock_timestamp() - make_interval(secs => p_window_secs);
  select count(*) into hits from public.merch_rate_hits where key = p_key;
  if hits >= p_limit then return false; end if;
  insert into public.merch_rate_hits(key, at) values (p_key, clock_timestamp());
  return true;
end $$;

-- Create an order from a server-issued quote. Fixed-rate quotes delegate to merch_reserve (001/002 contract).
create or replace function public.merch_reserve_quote(p_buyer uuid, p_buyer_quote uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  q public.merch_quotes%rowtype;
  slot public.merch_slots%rowtype;
  existing public.merch_orders%rowtype;
  oid uuid;
  adjusted boolean;
begin
  if p_buyer is null or p_buyer_quote is null then raise exception 'invalid quote'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_buyer_quote::text, 0));
  select * into q from public.merch_quotes where id = p_buyer_quote for update;
  if not found then raise exception 'quote missing'; end if;
  if q.buyer_id <> p_buyer then raise exception 'not owner'; end if;
  if q.status <> 'open' or q.expires_at <= clock_timestamp() then raise exception 'quote expired'; end if;
  select * into existing from public.merch_orders where quote_id = q.id;
  if found then
    if existing.buyer_id = p_buyer then return existing.id; end if;
    raise exception 'quote conflict';
  end if;
  select * into strict slot from public.merch_slots where id = q.slot_id for update;
  if not slot.active or slot.valid_until <= clock_timestamp() or q.qty < slot.moq or q.qty > slot.remaining then
    raise exception 'unavailable';
  end if;
  adjusted := (q.unit_idr <> slot.unit_idr) or q.discount_idr > 0 or q.sponsor_idr > 0;
  if not adjusted then
    oid := public.merch_reserve(p_buyer, q.id, q.slot_id, q.qty, q.shipping_idr::int,
      slot.unit_idr::bigint * q.qty + q.shipping_idr, q.spec);
  else
    if q.unit_idr > slot.unit_idr then raise exception 'invalid unit'; end if;
    update public.merch_slots set remaining = remaining - q.qty where id = q.slot_id;
    insert into public.merch_orders(buyer_id, quote_id, total_idr, quote_expires_at, snapshot)
    values (p_buyer, q.id, q.total_idr, least(q.expires_at, clock_timestamp() + interval '15 minutes'),
      jsonb_build_object('design', q.spec, 'vendor', slot.vendor_id, 'sku', slot.sku,
        'unit', q.unit_idr, 'qty', q.qty, 'shipping', q.shipping_idr,
        'discount', q.discount_idr, 'sponsor', q.sponsor_idr))
    returning id into oid;
    insert into public.merch_holds(order_id, slot_id, qty) values (oid, q.slot_id, q.qty);
  end if;
  update public.merch_orders set
    kind = q.kind, design_id = q.design_id, design_revision = q.design_revision, team_id = q.team_id,
    subtotal_idr = q.subtotal_idr, shipping_idr = q.shipping_idr, discount_idr = q.discount_idr,
    sponsor_idr = q.sponsor_idr
  where id = oid;
  update public.merch_quotes set status = 'consumed', order_id = oid where id = q.id;
  return oid;
end $$;

-- Persist split billing parts exactly once and reconcile against the order total.
create or replace function public.merch_parts_init(p_order uuid, p_parts jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.merch_orders%rowtype; total bigint; n int;
begin
  if p_parts is null or jsonb_typeof(p_parts) <> 'array' or jsonb_array_length(p_parts) = 0 then
    raise exception 'invalid parts';
  end if;
  select * into strict o from public.merch_orders where id = p_order for update;
  if exists (select 1 from public.merch_order_parts where order_id = p_order) then
    raise exception 'parts exist';
  end if;
  select sum((p->>'amount_idr')::bigint), count(*) into total, n from jsonb_array_elements(p_parts) p
   where (p->>'amount_idr')::bigint > 0;
  if total is distinct from o.total_idr then raise exception 'parts must equal order total'; end if;
  insert into public.merch_order_parts(order_id, part_key, payer_label, amount_idr, payer_user_id)
  select p_order, p->>'part_key', coalesce(p->>'payer_label',''), (p->>'amount_idr')::bigint,
         nullif(p->>'payer_user_id','')::uuid
    from jsonb_array_elements(p_parts) p;
  update public.merch_orders set updated_at = now() where id = p_order;
end $$;

-- Exactly-once post-payment records: commission, creator royalty, payout and fulfillment skeleton.
create or replace function public.merch_after_paid(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.merch_orders%rowtype; base bigint; comm bigint; vend uuid;
begin
  select * into strict o from public.merch_orders where id = p_order;
  if o.state <> 'paid' then raise exception 'order not paid'; end if;
  select s.vendor_id into vend from public.merch_holds h join public.merch_slots s on s.id = h.slot_id where h.order_id = p_order;
  if o.kind in ('team','store') then
    base := coalesce(o.subtotal_idr, o.total_idr) - coalesce(o.discount_idr, 0);
    comm := round(base * 0.05);
    insert into public.merch_commissions(order_id, kind, base_idr, rate_pct, amount_idr, beneficiary_id)
      values (p_order, 'platform_commission', base, 5, comm, null)
      on conflict (order_id, kind) do nothing;
    if comm > 0 then
      insert into public.merch_ledger(order_id, entry_kind, direction, amount_idr, provider_ref)
        values (p_order, 'commission', 'out', comm, 'platform:'||p_order::text)
        on conflict (order_id, entry_kind, provider_ref) do nothing;
    end if;
    if o.design_id is not null then
      insert into public.merch_commissions(order_id, kind, base_idr, rate_pct, amount_idr, beneficiary_id)
      select p_order, 'creator_royalty', base, l.royalty_pct, round(base * l.royalty_pct / 100), l.creator_id
        from public.merch_design_licenses l
       where l.design_id = o.design_id and l.status = 'approved'
      on conflict (order_id, kind) do nothing;
    end if;
  end if;
  if vend is not null then
    insert into public.merch_payouts(vendor_id, order_id, gross_idr, commission_idr, amount_idr)
    select vend, p_order, o.total_idr,
      least(coalesce((select amount_idr from public.merch_commissions c where c.order_id = p_order and c.kind = 'platform_commission'), 0), o.total_idr - 1),
      o.total_idr - least(coalesce((select amount_idr from public.merch_commissions c where c.order_id = p_order and c.kind = 'platform_commission'), 0), o.total_idr - 1)
    on conflict (order_id) do nothing;
    insert into public.merch_fulfillments(order_id, vendor_id)
      values (p_order, vend) on conflict (order_id) do nothing;
  end if;
end $$;

-- Mark one part paid (called from trusted payment callback). Marks the order paid when every part is settled.
create or replace function public.merch_part_confirm(p_order uuid, p_part uuid, p_invoice text, p_amount bigint, p_state text)
returns text language plpgsql security definer set search_path = '' as $$
declare o public.merch_orders%rowtype; pt public.merch_order_parts%rowtype; openp int;
begin
  select * into o from public.merch_orders where id = p_order for update;
  if not found then raise exception 'order missing'; end if;
  select * into pt from public.merch_order_parts where id = p_part and order_id = p_order for update;
  if not found then raise exception 'part missing'; end if;
  if pt.invoice is distinct from p_invoice or pt.amount_idr is distinct from p_amount then
    raise exception 'part mismatch';
  end if;
  if p_state = 'paid' then
    if pt.status = 'paid' then return o.state; end if;
    if o.state not in ('creating','pending') then raise exception 'order not payable'; end if;
    update public.merch_order_parts set status = 'paid', paid_at = now(), checkout_url = null where id = p_part;
    insert into public.merch_ledger(order_id, entry_kind, direction, amount_idr, provider_ref)
      values (p_order, 'payment', 'in', p_amount, p_invoice)
      on conflict (order_id, entry_kind, provider_ref) do nothing;
    select count(*) into openp from public.merch_order_parts where order_id = p_order and status = 'pending';
    if openp = 0 then
      if o.state <> 'paid' then
        update public.merch_orders set state = 'paid', paid_at = now(), checkout_url = null, updated_at = now()
          where id = p_order;
        if o.invoice is not null then
          insert into public.merch_events(invoice, event) values (o.invoice, 'paid')
            on conflict do nothing;
        end if;
        perform public.merch_after_paid(p_order);
      end if;
      return 'paid';
    end if;
    return 'pending';
  elsif p_state = 'expired' then
    if pt.status = 'paid' then return o.state; end if;
    -- Clear only this part's invoice/link so a fresh invoice can be issued; keep the
    -- order-level invoice non-null (001 quote-state invariant).
    update public.merch_order_parts set checkout_url = null, invoice = null where id = p_part;
    update public.merch_orders set updated_at = now() where id = p_order;
    return o.state;
  elsif p_state = 'refunded' then
    raise exception 'use merch_refund_apply';
  end if;
  return o.state;
end $$;

-- Payment state transition for single-invoice orders (invoice on the order row).
create or replace function public.merch_order_settle(p_order uuid, p_invoice text, p_total bigint, p_state text)
returns text language plpgsql security definer set search_path = '' as $$
declare o public.merch_orders%rowtype; st text; pt public.merch_order_parts%rowtype;
begin
  select * into o from public.merch_orders where id = p_order for update;
  if not found or o.invoice is distinct from p_invoice or o.total_idr is distinct from p_total then
    raise exception 'order mismatch';
  end if;
  if p_state = 'paid' then
    select * into pt from public.merch_order_parts where order_id = p_order and status = 'pending' limit 1;
    if found and pt.invoice = p_invoice then
      return public.merch_part_confirm(p_order, pt.id, p_invoice, p_total, 'paid');
    end if;
  end if;
  st := public.merch_confirm(p_invoice, p_total, p_state);
  if p_state = 'paid' then
    insert into public.merch_ledger(order_id, entry_kind, direction, amount_idr, provider_ref)
      values (p_order, 'payment', 'in', p_total, p_invoice)
      on conflict (order_id, entry_kind, provider_ref) do nothing;
    update public.merch_order_parts set status = 'paid', paid_at = now(), checkout_url = null
      where order_id = p_order and invoice = p_invoice and status = 'pending';
    perform public.merch_after_paid(p_order);
  end if;
  return st;
end $$;

-- Approve + apply a refund. Partial refunds reduce refunded_idr; full refunds move state to refunded and hold payout.
create or replace function public.merch_refund_apply(p_refund uuid, p_admin uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare r public.merch_refunds%rowtype; o public.merch_orders%rowtype; new_ref bigint; st text;
begin
  select * into r from public.merch_refunds where id = p_refund for update;
  if not found then raise exception 'refund missing'; end if;
  if r.status <> 'approved' then raise exception 'refund not approved'; end if;
  select * into o from public.merch_orders where id = r.order_id for update;
  if o.state <> 'paid' then raise exception 'order not refundable'; end if;
  if r.amount_idr > o.total_idr - o.refunded_idr then raise exception 'refund exceeds paid amount'; end if;
  new_ref := o.refunded_idr + r.amount_idr;
  update public.merch_orders set refunded_idr = new_ref, updated_at = now() where id = o.id;
  insert into public.merch_ledger(order_id, entry_kind, direction, amount_idr, provider_ref, meta)
    values (o.id, 'refund', 'out', r.amount_idr, 'refund:'||r.id::text, jsonb_build_object('refund_id', r.id))
    on conflict (order_id, entry_kind, provider_ref) do nothing;
  update public.merch_refunds set status = 'processed', processed_at = now(), decided_by = coalesce(decided_by, p_admin) where id = r.id;
  update public.merch_payouts set status = 'held', hold_reason = 'refund '||r.id::text where order_id = o.id and status in ('pending','paid');
  if new_ref >= o.total_idr then
    if o.invoice is not null then
      st := public.merch_confirm(o.invoice, o.total_idr, 'refunded');
    else
      update public.merch_orders set state = 'refunded', updated_at = now() where id = o.id;
    end if;
  end if;
  perform public.merch_audit_write(p_admin, 'admin', 'refund_applied', 'merch_orders', o.id::text,
    jsonb_build_object('refund_id', r.id, 'amount_idr', r.amount_idr, 'refunded_idr', new_ref));
  return 'processed';
end $$;

-- Production state machine. Fails closed when packet or reconciliation is incomplete.
create or replace function public.merch_advance(
  p_order uuid, p_to text, p_actor uuid, p_actor_role text, p_note text default '',
  p_carrier text default '', p_tracking text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare f public.merch_fulfillments%rowtype; o public.merch_orders%rowtype; p public.merch_production_packets%rowtype;
  parts_sum bigint; ledger_in bigint; ledger_out bigint; passed_count int; missing int; next_state text;
begin
  select * into f from public.merch_fulfillments where order_id = p_order for update;
  if not found then raise exception 'fulfillment missing'; end if;
  select * into strict o from public.merch_orders where id = p_order for update;
  if p_actor_role in ('vendor_operator','vendor_owner','vendor_finance') and not exists (
    select 1 from public.merch_roles r where r.user_id = p_actor and r.vendor_id = f.vendor_id
      and r.role in ('vendor_owner','vendor_operator','vendor_finance'))
  then raise exception 'forbidden vendor'; end if;
  if p_actor_role = 'vendor_finance' and p_to not in ('shipped','delivered') then raise exception 'forbidden role'; end if;
  if exists (select 1 from public.merch_disputes where order_id = p_order and status = 'open')
     and p_to in ('in_production','shipped','delivered') then
    raise exception 'dispute hold';
  end if;
  if p_to in ('in_production','qc','shipped','delivered') and o.state <> 'paid' then
    raise exception 'payment not settled';
  end if;
  -- Reconciliation gate before production starts from accepted (or rework)
  if p_to = 'in_production' and f.production_state in ('accepted','qc_failed') then
    if f.proof_approved_at is null then raise exception 'proof not approved'; end if;
    select * into p from public.merch_production_packets where order_id = p_order;
    if not found or p.blocked_reason <> '' then raise exception 'production packet incomplete'; end if;
    select coalesce(sum(amount_idr),0) into parts_sum from public.merch_order_parts where order_id = p_order;
    if parts_sum is distinct from o.total_idr then raise exception 'parts not reconciled'; end if;
    select coalesce(sum(amount_idr) filter (where direction='in'),0),
           coalesce(sum(amount_idr) filter (where direction='out' and entry_kind='refund'),0)
      into ledger_in, ledger_out from public.merch_ledger where order_id = p_order;
    if ledger_in - ledger_out <> o.total_idr - o.refunded_idr then raise exception 'ledger mismatch'; end if;
  end if;
  -- Allowed transitions
  next_state := null;
  if f.production_state = 'accepted' and p_to = 'in_production' then next_state := 'in_production';
  elsif f.production_state = 'in_production' and p_to = 'qc' then next_state := 'qc';
  elsif f.production_state = 'qc' and p_to = 'qc_failed' then next_state := 'qc_failed';
  elsif f.production_state = 'qc_failed' and p_to = 'in_production' then next_state := 'in_production';
  elsif f.production_state = 'qc' and p_to = 'shipped' then
    if o.state <> 'paid' or o.refunded_idr > 0 then raise exception 'refunded order cannot ship';
    end if;
    select count(*) filter (where passed), count(*) into passed_count, missing from public.merch_qc_checks where order_id = p_order;
    if missing < 3 or passed_count < 3 then raise exception 'qc incomplete'; end if;
    if trim(coalesce(p_tracking,'')) = '' or trim(coalesce(p_carrier,'')) = '' then raise exception 'tracking required'; end if;
    next_state := 'shipped';
  elsif f.production_state = 'shipped' and p_to = 'delivered' then next_state := 'delivered';
  end if;
  if next_state is null then raise exception 'invalid transition % -> %', f.production_state, p_to; end if;
  update public.merch_fulfillments set production_state = next_state,
    carrier = case when next_state = 'shipped' then trim(p_carrier) else carrier end,
    tracking_no = case when next_state = 'shipped' then trim(p_tracking) else tracking_no end,
    shipped_at = case when next_state = 'shipped' then now() else shipped_at end,
    delivered_at = case when next_state = 'delivered' then now() else delivered_at end,
    updated_at = now()
  where order_id = p_order;
  insert into public.merch_fulfillment_events(order_id, from_state, to_state, actor_id, actor_role, note)
    values (p_order, f.production_state, next_state, p_actor, coalesce(p_actor_role,'system'), coalesce(p_note,''));
  if next_state = 'delivered' then
    update public.merch_payouts set status = case when status = 'held' then 'held' else 'pending' end
      where order_id = p_order;
  end if;
  if next_state = 'qc_failed' then
    update public.merch_qc_checks set passed = false where order_id = p_order;
  end if;
  return next_state;
end $$;

create or replace function public.merch_dispute_open(p_order uuid, p_actor uuid, p_reason text, p_detail text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare o public.merch_orders%rowtype; id uuid;
begin
  select * into o from public.merch_orders where id = p_order for update;
  if not found then raise exception 'order missing'; end if;
  if p_reason not in ('Ukuran tidak sesuai','Salah cetak','Terlambat','Barang rusak','Lainnya') then raise exception 'invalid reason'; end if;
  insert into public.merch_disputes(order_id, opened_by, reason, detail)
  values (p_order, p_actor, p_reason, left(coalesce(p_detail,''), 1000)) returning id into id;
  update public.merch_payouts set status = 'held', hold_reason = 'sengketa '||id::text
    where order_id = p_order and status = 'pending';
  perform public.merch_audit_write(p_actor, 'buyer', 'dispute_open', 'merch_disputes', id::text,
    jsonb_build_object('order_id', p_order, 'reason', p_reason));
  return id;
end $$;

create or replace function public.merch_dispute_close(p_dispute uuid, p_admin uuid, p_status text, p_resolution text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare d public.merch_disputes%rowtype;
begin
  if p_status not in ('resolved','rejected') then raise exception 'invalid status'; end if;
  select * into d from public.merch_disputes where id = p_dispute for update;
  if not found or d.status <> 'open' then raise exception 'dispute not open'; end if;
  update public.merch_disputes set status = p_status, resolution = left(coalesce(p_resolution,''), 1000), resolved_by = p_admin, resolved_at = now() where id = p_dispute;
  if p_status = 'rejected' then
    update public.merch_payouts set status = 'pending', hold_reason = '' where order_id = d.order_id and status = 'held' and hold_reason = 'sengketa '||d.id::text;
  end if;
  perform public.merch_audit_write(p_admin, 'admin', 'dispute_'||p_status, 'merch_disputes', d.id::text,
    jsonb_build_object('order_id', d.order_id));
end $$;

-- Expire stale quotes/holds safely. Ambiguous creating orders are routed to the reconciler queue, never released.
create or replace function public.merch_expire_stale()
returns int language plpgsql security definer set search_path = '' as $$
declare n int := 0; r record;
begin
  for r in select o.id, o.invoice, o.quote_id from public.merch_orders o
    where o.state = 'quoted' and o.quote_expires_at <= clock_timestamp()
      and exists (select 1 from public.merch_holds h where h.order_id = o.id and h.released_at is null) loop
    update public.merch_quotes set status = 'expired' where id = r.quote_id and status = 'open';
    perform public.merch_release(r.id);
    n := n + 1;
  end loop;
  for r in select id, invoice from public.merch_orders where state = 'creating' and invoice is not null and updated_at < now() - interval '10 minutes' loop
    insert into public.merch_reconcile_queue(invoice) values (r.invoice) on conflict do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Worker helper: mark merch_events processed once; refunds hold payouts.
create or replace function public.merch_events_claim(p_limit int default 50)
returns table(invoice text, event text) language plpgsql security definer set search_path = '' as $$
begin
  return query
  with claimed as (
    select e.invoice, e.event from public.merch_events e
     where e.processed_at is null
     order by e.created_at
     limit p_limit
     for update skip locked
  )
  update public.merch_events e set processed_at = now()
    from claimed c where e.invoice = c.invoice and e.event = c.event and e.processed_at is null
    returning e.invoice, e.event;
end $$;

-- Reconciler queue for ambiguous invoices.
create or replace function public.merch_reconcile_schedule(p_invoice text, p_error text default '')
returns void language sql security definer set search_path = '' as $$
  insert into public.merch_reconcile_queue(invoice, attempts, next_attempt_at, last_error, status)
  values (p_invoice, 1, clock_timestamp() + interval '2 minutes', left(coalesce(p_error,''), 300), 'open')
  on conflict (invoice) do update set
    attempts = public.merch_reconcile_queue.attempts + 1,
    next_attempt_at = clock_timestamp() + (interval '2 minutes' * least(public.merch_reconcile_queue.attempts + 1, 16)),
    last_error = left(coalesce(p_error,''), 300),
    status = case when public.merch_reconcile_queue.attempts + 1 >= 6 then 'manual' else 'open' end,
    updated_at = now();
$$;

revoke all on function
  public.merch_audit_write(uuid,text,text,text,text,jsonb),
  public.merch_retention_purge(int),
  public.merch_rate_allow(text,int,int),
  public.merch_reserve_quote(uuid,uuid),
  public.merch_parts_init(uuid,jsonb),
  public.merch_part_confirm(uuid,uuid,text,bigint,text),
  public.merch_order_settle(uuid,text,bigint,text),
  public.merch_after_paid(uuid),
  public.merch_refund_apply(uuid,uuid),
  public.merch_advance(uuid,text,uuid,text,text,text,text),
  public.merch_dispute_open(uuid,uuid,text,text),
  public.merch_dispute_close(uuid,uuid,text,text),
  public.merch_expire_stale(),
  public.merch_events_claim(int),
  public.merch_reconcile_schedule(text,text)
from public, anon, authenticated;

grant execute on function
  public.merch_audit_write(uuid,text,text,text,text,jsonb),
  public.merch_retention_purge(int),
  public.merch_rate_allow(text,int,int),
  public.merch_reserve_quote(uuid,uuid),
  public.merch_parts_init(uuid,jsonb),
  public.merch_part_confirm(uuid,uuid,text,bigint,text),
  public.merch_order_settle(uuid,text,bigint,text),
  public.merch_after_paid(uuid),
  public.merch_refund_apply(uuid,uuid),
  public.merch_advance(uuid,text,uuid,text,text,text,text),
  public.merch_dispute_open(uuid,uuid,text,text),
  public.merch_dispute_close(uuid,uuid,text,text),
  public.merch_expire_stale(),
  public.merch_events_claim(int),
  public.merch_reconcile_schedule(text,text)
to service_role;

commit;
