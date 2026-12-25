-- Alur banyak mitra jersey (26 Des 2026).
-- Terima/tolak mitra 24 jam, tanggal siap (10 hari standar), biaya kilat 25%, nego di atas 12 pcs,
-- pindah mitra, pencairan mitra setelah barang diterima, dan profil draf mitra calon.
-- Aditif: tidak menghapus kolom atau data lama.

-- ---------------------------------------------------------------------------
-- Mitra: kontak, hari standar, kilat per mitra, harga terendah rahasia per layanan
-- ---------------------------------------------------------------------------
alter table public.merch_vendors
  add column if not exists instagram text not null default '',
  add column if not exists whatsapp text not null default '',
  add column if not exists bio text not null default '',
  add column if not exists standard_days int not null default 10 check (standard_days between 1 and 60),
  -- null = mitra tidak melayani kilat. Angka = paling cepat berapa hari.
  add column if not exists rush_min_days int check (rush_min_days is null or rush_min_days between 1 and 59);

alter table public.merch_vendor_services
  add column if not exists floor_unit_idr int check (floor_unit_idr is null or floor_unit_idr between 1000 and 100000000);

-- ---------------------------------------------------------------------------
-- Penawaran dan pesanan: biaya kilat dan janji hari
-- ---------------------------------------------------------------------------
alter table public.merch_quotes
  add column if not exists rush_idr bigint not null default 0 check (rush_idr >= 0),
  add column if not exists promised_days int check (promised_days is null or promised_days between 1 and 60),
  add column if not exists negotiation_id uuid;
alter table public.merch_orders
  add column if not exists rush_idr bigint not null default 0 check (rush_idr >= 0),
  add column if not exists promised_days int check (promised_days is null or promised_days between 1 and 60);

do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.merch_quotes'::regclass and contype = 'c'
     and pg_get_constraintdef(oid) like '%subtotal_idr - discount_idr%' and pg_get_constraintdef(oid) like '%total_idr =%';
  if c is not null then execute format('alter table public.merch_quotes drop constraint %I', c); end if;
end $$;
alter table public.merch_quotes drop constraint if exists merch_quotes_total_rush_chk;
alter table public.merch_quotes add constraint merch_quotes_total_rush_chk
  check (total_idr = subtotal_idr - discount_idr + shipping_idr + rush_idr);

alter table public.merch_commissions drop constraint if exists merch_commissions_kind_check;
alter table public.merch_commissions add constraint merch_commissions_kind_check
  check (kind in ('platform_commission','creator_royalty','rush_share'));

-- ---------------------------------------------------------------------------
-- Hitungan tanggal siap: salinan persis partner-rules.ts readyAt()
-- Hari dihitung dari hari konfirmasi (besoknya bila jam 16.00 WIB atau lebih), siap jam 10.00 WIB.
-- ---------------------------------------------------------------------------
create or replace function public.merch_ready_at(p_from timestamptz, p_days int default 10)
returns timestamptz language sql immutable set search_path = '' as $$
  select ((date_trunc('day', p_from at time zone 'Asia/Jakarta')
           + case when extract(hour from p_from at time zone 'Asia/Jakarta') >= 16 then interval '1 day' else interval '0' end
           + make_interval(days => p_days) + interval '10 hours') at time zone 'Asia/Jakarta')
$$;

-- ---------------------------------------------------------------------------
-- Terima atau tolak oleh mitra
-- ---------------------------------------------------------------------------
alter table public.merch_fulfillments
  add column if not exists decision text not null default 'pending' check (decision in ('pending','accepted','declined','expired')),
  add column if not exists decision_due_at timestamptz not null default now() + interval '24 hours',
  add column if not exists decided_at timestamptz,
  add column if not exists decline_reason text not null default '',
  add column if not exists promised_days int not null default 10,
  add column if not exists ready_at timestamptz,
  add column if not exists declined_vendors uuid[] not null default '{}';
-- Pesanan yang sudah berjalan dianggap diterima.
update public.merch_fulfillments set decision = 'accepted', decided_at = coalesce(decided_at, updated_at)
 where decision = 'pending';

create or replace function public.merch_fulfillment_decision_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.production_state is distinct from old.production_state and new.decision <> 'accepted' then
    raise exception 'partner has not accepted';
  end if;
  return new;
end $$;
drop trigger if exists merch_fulfillment_decision_guard on public.merch_fulfillments;
create trigger merch_fulfillment_decision_guard before update on public.merch_fulfillments
  for each row execute function public.merch_fulfillment_decision_guard();

create or replace function public.merch_partner_decide(p_order uuid, p_actor uuid, p_accept boolean, p_reason text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare f public.merch_fulfillments%rowtype;
begin
  select * into f from public.merch_fulfillments where order_id = p_order for update;
  if not found then raise exception 'fulfillment missing'; end if;
  if not exists (select 1 from public.merch_roles r where r.user_id = p_actor and r.vendor_id = f.vendor_id
                   and r.role in ('vendor_owner','vendor_operator')) then
    raise exception 'forbidden vendor';
  end if;
  if f.decision <> 'pending' then raise exception 'already decided'; end if;
  if f.decision_due_at <= now() then
    update public.merch_fulfillments set decision = 'expired', decided_at = now(),
      declined_vendors = array_append(declined_vendors, vendor_id), updated_at = now() where order_id = p_order;
    return 'expired';
  end if;
  if p_accept then
    update public.merch_fulfillments set decision = 'accepted', decided_at = now(),
      ready_at = public.merch_ready_at(now(), promised_days), updated_at = now() where order_id = p_order;
    perform public.merch_audit_write(p_actor, 'vendor_operator', 'partner_accept', 'merch_fulfillments', p_order::text, '{}'::jsonb);
    return 'accepted';
  end if;
  update public.merch_fulfillments set decision = 'declined', decided_at = now(), decline_reason = left(coalesce(p_reason,''), 300),
    declined_vendors = array_append(declined_vendors, vendor_id), updated_at = now() where order_id = p_order;
  perform public.merch_audit_write(p_actor, 'vendor_operator', 'partner_decline', 'merch_fulfillments', p_order::text,
    jsonb_build_object('reason', left(coalesce(p_reason,''), 300)));
  return 'declined';
end $$;

-- Tandai pesanan yang lewat 24 jam tanpa jawaban; mengembalikan nomor pesanan yang perlu dipindah.
create or replace function public.merch_expire_decisions()
returns setof uuid language plpgsql security definer set search_path = '' as $$
begin
  return query
  update public.merch_fulfillments set decision = 'expired', decided_at = now(),
    declined_vendors = array_append(declined_vendors, vendor_id), updated_at = now()
   where decision = 'pending' and decision_due_at <= now()
  returning order_id;
end $$;

-- Pindah pesanan yang ditolak atau lewat waktu ke mitra lain (slot baru). Harga pembeli tidak berubah.
create or replace function public.merch_reassign(p_order uuid, p_new_slot uuid, p_actor uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare f public.merch_fulfillments%rowtype; h public.merch_holds%rowtype; ns public.merch_slots%rowtype; v public.merch_vendors%rowtype;
begin
  select * into f from public.merch_fulfillments where order_id = p_order for update;
  if not found then raise exception 'fulfillment missing'; end if;
  if f.decision not in ('declined','expired') then raise exception 'not reassignable'; end if;
  if f.production_state <> 'accepted' then raise exception 'production started'; end if;
  select * into h from public.merch_holds where order_id = p_order and released_at is null for update;
  if not found then raise exception 'hold missing'; end if;
  select * into strict ns from public.merch_slots where id = p_new_slot for update;
  select * into strict v from public.merch_vendors where id = ns.vendor_id;
  if v.status <> 'verified' or not ns.active or ns.valid_until <= now() or ns.remaining < h.qty or h.qty < ns.moq
     or v.id = any(f.declined_vendors) then
    raise exception 'unavailable';
  end if;
  update public.merch_slots set remaining = remaining + h.qty where id = h.slot_id;
  update public.merch_slots set remaining = remaining - h.qty where id = ns.id;
  update public.merch_holds set slot_id = ns.id where order_id = p_order and released_at is null;
  update public.merch_fulfillments set vendor_id = v.id, decision = 'pending', decision_due_at = now() + interval '24 hours',
    decided_at = null, decline_reason = '', ready_at = null, updated_at = now() where order_id = p_order;
  update public.merch_payouts set vendor_id = v.id where order_id = p_order and status in ('pending','held');
  perform public.merch_audit_write(p_actor, 'system', 'partner_reassign', 'merch_fulfillments', p_order::text,
    jsonb_build_object('from', f.vendor_id, 'to', v.id));
  return v.id;
end $$;

-- ---------------------------------------------------------------------------
-- Pencairan mitra: tidak sebelum barang diterima, lalu tunggu 3 hari
-- ---------------------------------------------------------------------------
alter table public.merch_payouts add column if not exists eligible_at timestamptz;
update public.merch_payouts p set eligible_at = f.delivered_at + interval '3 days'
  from public.merch_fulfillments f where f.order_id = p.order_id and f.delivered_at is not null and p.eligible_at is null;

create or replace function public.merch_payout_eligibility()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.production_state = 'delivered' and old.production_state is distinct from 'delivered' then
    update public.merch_payouts set eligible_at = coalesce(new.delivered_at, now()) + interval '3 days'
     where order_id = new.order_id and eligible_at is null;
  end if;
  return new;
end $$;
drop trigger if exists merch_payout_eligibility on public.merch_fulfillments;
create trigger merch_payout_eligibility after update of production_state on public.merch_fulfillments
  for each row execute function public.merch_payout_eligibility();

create or replace function public.merch_payout_paid_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and (new.eligible_at is null or new.eligible_at > now()) then
    raise exception 'payout not yet eligible';
  end if;
  return new;
end $$;
drop trigger if exists merch_payout_paid_guard on public.merch_payouts;
create trigger merch_payout_paid_guard before update on public.merch_payouts
  for each row execute function public.merch_payout_paid_guard();

-- ---------------------------------------------------------------------------
-- Reservasi penawaran (salinan dari 20261220000003 dengan biaya kilat dan janji hari)
-- ---------------------------------------------------------------------------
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
  adjusted := (q.unit_idr <> slot.unit_idr) or q.discount_idr > 0 or q.sponsor_idr > 0 or q.rush_idr > 0;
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
        'discount', q.discount_idr, 'sponsor', q.sponsor_idr, 'rush', q.rush_idr))
    returning id into oid;
    insert into public.merch_holds(order_id, slot_id, qty) values (oid, q.slot_id, q.qty);
  end if;
  update public.merch_orders set
    kind = q.kind, design_id = q.design_id, design_revision = q.design_revision, team_id = q.team_id,
    subtotal_idr = q.subtotal_idr, shipping_idr = q.shipping_idr, discount_idr = q.discount_idr,
    sponsor_idr = q.sponsor_idr, rush_idr = q.rush_idr, promised_days = q.promised_days
  where id = oid;
  update public.merch_quotes set status = 'consumed', order_id = oid where id = q.id;
  if q.negotiation_id is not null then
    update public.merch_negotiations set status = 'used' where id = q.negotiation_id and status = 'accepted';
  end if;
  return oid;
end $$;

-- ---------------------------------------------------------------------------
-- Setelah bayar: komisi dasar tetap 5% (tidak diubah), bagian Stadione dari biaya kilat dicatat terpisah,
-- pencairan mitra belum layak cair sampai barang diterima (eligible_at diisi saat delivered).
-- ---------------------------------------------------------------------------
create or replace function public.merch_after_paid(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.merch_orders%rowtype; base bigint; comm bigint; vend uuid; rush_share bigint; total_comm bigint;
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
  if coalesce(o.rush_idr, 0) > 0 then
    -- Biaya kilat 25%: 20 poin mitra, 5 poin Stadione, jadi Stadione memegang 20% dari biayanya.
    rush_share := round(o.rush_idr * 0.2);
    insert into public.merch_commissions(order_id, kind, base_idr, rate_pct, amount_idr, beneficiary_id)
      values (p_order, 'rush_share', o.rush_idr, 20, rush_share, null)
      on conflict (order_id, kind) do nothing;
  end if;
  if vend is not null then
    select coalesce(sum(amount_idr), 0) into total_comm from public.merch_commissions c
     where c.order_id = p_order and c.kind in ('platform_commission','rush_share');
    total_comm := least(total_comm, o.total_idr - 1);
    insert into public.merch_payouts(vendor_id, order_id, gross_idr, commission_idr, amount_idr)
    values (vend, p_order, o.total_idr, total_comm, o.total_idr - total_comm)
    on conflict (order_id) do nothing;
    insert into public.merch_fulfillments(order_id, vendor_id, promised_days, decision_due_at)
      values (p_order, vend, coalesce(o.promised_days, (select standard_days from public.merch_vendors where id = vend), 10),
              now() + interval '24 hours')
      on conflict (order_id) do nothing;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Nego (pesanan 13 pcs ke atas)
-- ---------------------------------------------------------------------------
create table if not exists public.merch_negotiations (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  vendor_id uuid not null references public.merch_vendors(id) on delete cascade,
  service_id uuid not null references public.merch_vendor_services(id) on delete cascade,
  slot_id uuid not null references public.merch_slots(id) on delete cascade,
  qty int not null check (qty >= 13),
  list_unit_idr int not null check (list_unit_idr > 0),
  offer_unit_idr int not null check (offer_unit_idr > 0),
  counter_unit_idr int check (counter_unit_idr is null or counter_unit_idr > 0),
  agreed_unit_idr int check (agreed_unit_idr is null or agreed_unit_idr > 0),
  round int not null default 1 check (round between 1 and 2),
  status text not null default 'offered' check (status in ('offered','countered','accepted','declined','expired','used')),
  answer_due_at timestamptz not null default now() + interval '24 hours',
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists merch_negotiations_vendor on public.merch_negotiations(vendor_id, status);
create index if not exists merch_negotiations_buyer on public.merch_negotiations(buyer_id, created_at desc);
alter table public.merch_quotes drop constraint if exists merch_quotes_negotiation_fk;
alter table public.merch_quotes add constraint merch_quotes_negotiation_fk
  foreign key (negotiation_id) references public.merch_negotiations(id) on delete set null;

-- ---------------------------------------------------------------------------
-- Profil draf mitra calon: belum terlihat pembeli; disalin ke pendaftaran mitra setelah mitra setuju.
-- ---------------------------------------------------------------------------
create table if not exists public.merch_partner_drafts (
  slug text primary key check (slug ~ '^[a-z0-9-]{3,48}$'),
  name text not null,
  instagram text not null default '',
  city text not null default '',
  bio text not null default '',
  -- Tiap fakta: {fact, source, read_on}. Hanya yang tampil publik di profil mereka.
  facts jsonb not null default '[]'::jsonb check (jsonb_typeof(facts) = 'array'),
  status text not null default 'draft' check (status in ('draft','agreed','linked')),
  vendor_id uuid references public.merch_vendors(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Hak akses: hanya backend
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['merch_negotiations','merch_partner_drafts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
revoke all on function public.merch_partner_decide(uuid,uuid,boolean,text), public.merch_expire_decisions(),
  public.merch_reassign(uuid,uuid,uuid), public.merch_ready_at(timestamptz,int) from public, anon, authenticated;
grant execute on function public.merch_partner_decide(uuid,uuid,boolean,text), public.merch_expire_decisions(),
  public.merch_reassign(uuid,uuid,uuid), public.merch_ready_at(timestamptz,int) to service_role;

insert into public.merch_partner_drafts(slug, name, instagram, city, bio, facts) values
('betajaya', 'Betajaya Production', 'betajayaproduction.jogja', '',
 'Produksi jersey custom. Di Instagram memakai nama BetaSukaJersey.',
 '[{"fact":"Nama tampilan Instagram: BetaSukaJersey","source":"Profil Instagram @betajayaproduction.jogja","read_on":"2026-12-26"},
   {"fact":"Bio: Mau Bikin Jersey Langsung Aja Call Me. Jam layanan Senin sampai Sabtu 09.00 sampai 17.00. Nomor WhatsApp tertera di bio.","source":"Profil Instagram","read_on":"2026-12-26"},
   {"fact":"Sorotan: PRICELIST, CUSTOM JERSEY, BARESI STORE (isinya berupa gambar, belum dibaca)","source":"Profil Instagram","read_on":"2026-12-26"},
   {"fact":"Kota belum dikonfirmasi; akunnya memakai kata Jogja","source":"Nama akun Instagram","read_on":"2026-12-26"}]'),
('artland', 'Artland Sport', 'artlandsport.id', '',
 'Sportswear dan jersey custom.',
 '[{"fact":"Profil: CUSTOM JERSEY & ACTIVEWEAR, kategori Sportswear Brands, tagar #neverstopcreate","source":"Profil Instagram @artlandsport.id","read_on":"2026-12-26"},
   {"fact":"Tautan di bio: Instagram, WhatsApp admin custom jersey, WhatsApp admin custom satuan, Shopee, Threads","source":"linktr.ee/artlandsport.id","read_on":"2026-12-26"},
   {"fact":"Sorotan: Fabric, Q&A, Crest/Logo, Katalog design, Font Pack, Collar type, Ready stock, Shopee, Event/Booth (gambar, belum dibaca)","source":"Profil Instagram","read_on":"2026-12-26"},
   {"fact":"Kota dan harga tidak tercantum di profil","source":"Profil Instagram","read_on":"2026-12-26"}]'),
('nine', 'Nine Apparel', 'nineapparel.id', '',
 'Jersey custom dan sportswear.',
 '[{"fact":"Profil: CUSTOM JERSEY & SPORTSWEAR, katalog di akun @ninecatalog","source":"Profil Instagram @nineapparel.id","read_on":"2026-12-26"},
   {"fact":"Jam toko: Senin sampai Jumat 09.00 sampai 20.00, Sabtu dan Minggu 09.00 sampai 17.00","source":"Profil Instagram","read_on":"2026-12-26"},
   {"fact":"Sorotan: Online Order, Font Collection, Produksi, Fabric, Custom Jersey, Colar, Offline Order, Retail (gambar, belum dibaca)","source":"Profil Instagram","read_on":"2026-12-26"},
   {"fact":"Tautan di bio: WA Custom Jersey, Shopee, TikTok","source":"linktr.ee/nineapparel","read_on":"2026-12-26"},
   {"fact":"Kota dan harga tidak tercantum di profil","source":"Profil Instagram","read_on":"2026-12-26"}]')
on conflict (slug) do nothing;
