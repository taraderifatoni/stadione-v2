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
  add column if not exists surcharge_idr bigint not null default 0 check (surcharge_idr >= 0),
  add column if not exists needed_by date,
  add column if not exists followup_of uuid references public.merch_orders(id) on delete set null,
  add column if not exists negotiation_id uuid;
alter table public.merch_orders
  add column if not exists rush_idr bigint not null default 0 check (rush_idr >= 0),
  add column if not exists surcharge_idr bigint not null default 0 check (surcharge_idr >= 0),
  add column if not exists needed_by date,
  add column if not exists followup_of uuid references public.merch_orders(id) on delete set null,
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
  check (total_idr = subtotal_idr - discount_idr + shipping_idr + rush_idr + surcharge_idr);

alter table public.merch_commissions drop constraint if exists merch_commissions_kind_check;
alter table public.merch_commissions add constraint merch_commissions_kind_check
  check (kind in ('platform_commission','creator_royalty','rush_share'));

-- ---------------------------------------------------------------------------
-- Kalender hari kerja pesanan: Minggu dan tanggal merah tidak dihitung, Sabtu dihitung.
-- Daftar libur diubah admin. Salinan persis partner-rules.ts readyOn().
-- ---------------------------------------------------------------------------
create table if not exists public.merch_holidays (
  day date primary key,
  name text not null default '',
  kind text not null default 'libur_nasional' check (kind in ('libur_nasional','cuti_bersama','lainnya'))
);
-- Sumber: SKB 3 Menteri libur nasional dan cuti bersama 2027 (setneg.go.id), dibaca 26 Des 2026, ditambah Natal 2026.
insert into public.merch_holidays(day, name, kind) values
 ('2026-12-25','Kelahiran Yesus Kristus (Natal)','libur_nasional'),
 ('2027-01-01','Tahun Baru 2027 Masehi','libur_nasional'),('2027-01-05','Isra Mikraj Nabi Muhammad saw.','libur_nasional'),
 ('2027-02-05','Cuti bersama Tahun Baru Imlek','cuti_bersama'),('2027-02-06','Tahun Baru Imlek 2578 Kongzili','libur_nasional'),
 ('2027-03-08','Hari Suci Nyepi (Tahun Baru Saka 1949)','libur_nasional'),('2027-03-09','Cuti bersama Idulfitri 1448 H','cuti_bersama'),
 ('2027-03-10','Idulfitri 1448 H','libur_nasional'),('2027-03-11','Idulfitri 1448 H','libur_nasional'),
 ('2027-03-12','Cuti bersama Idulfitri 1448 H','cuti_bersama'),('2027-03-15','Cuti bersama Idulfitri 1448 H','cuti_bersama'),
 ('2027-03-25','Cuti bersama Wafat Yesus Kristus','cuti_bersama'),('2027-03-26','Wafat Yesus Kristus','libur_nasional'),
 ('2027-03-28','Hari Kebangkitan Yesus Kristus (Paskah)','libur_nasional'),('2027-05-01','Hari Buruh Internasional','libur_nasional'),
 ('2027-05-06','Kenaikan Yesus Kristus','libur_nasional'),('2027-05-17','Iduladha 1448 H','libur_nasional'),
 ('2027-05-18','Cuti bersama Iduladha','cuti_bersama'),('2027-05-19','Cuti bersama Waisak','cuti_bersama'),
 ('2027-05-20','Hari Raya Waisak 2571 BE','libur_nasional'),('2027-06-01','Hari Lahir Pancasila','libur_nasional'),
 ('2027-06-06','1 Muharam Tahun Baru Islam 1449 H','libur_nasional'),('2027-08-15','Maulid Nabi Muhammad SAW','libur_nasional'),
 ('2027-08-17','Proklamasi Kemerdekaan','libur_nasional'),('2027-12-24','Cuti bersama Natal','cuti_bersama'),
 ('2027-12-25','Kelahiran Yesus Kristus (Natal)','libur_nasional'),('2027-12-26','Isra Mikraj Nabi Muhammad saw.','libur_nasional')
on conflict (day) do nothing;

-- Angka aturan yang bisa diubah admin (nilai awal disetujui Tara 26 Des 2026).
create table if not exists public.merch_settings (
  key text primary key,
  value_num numeric not null,
  label text not null default ''
);
insert into public.merch_settings(key, value_num, label) values
 ('followup_free_days', 3, 'Pesanan susulan tanpa tambahan biaya bila masih dalam sekian hari sejak mitra menerima'),
 ('followup_surcharge_pct', 20, 'Tambahan biaya pesanan susulan setelah batas hari (persen)'),
 ('late_pct_per_day', 5, 'Potongan keterlambatan per hari kerja bila pembeli tidak setuju jadwal baru (persen)'),
 ('late_max_pct', 25, 'Batas potongan keterlambatan (persen)')
on conflict (key) do nothing;

create or replace function public.merch_is_countable(d date)
returns boolean language sql stable set search_path = '' as $$
  select extract(dow from d) <> 0 and not exists (select 1 from public.merch_holidays h where h.day = d)
$$;

create or replace function public.merch_add_work_days(p_from date, p_n int)
returns date language plpgsql stable set search_path = '' as $$
declare d date := p_from; left_n int := p_n;
begin
  while left_n > 0 loop
    d := d + 1;
    if public.merch_is_countable(d) then left_n := left_n - 1; end if;
  end loop;
  return d;
end $$;

create or replace function public.merch_work_days_between(p_a date, p_b date)
returns int language plpgsql stable set search_path = '' as $$
declare d date := p_a; n int := 0;
begin
  while d < p_b loop
    d := d + 1;
    if public.merch_is_countable(d) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Tanggal siap: mulai hari konfirmasi (besoknya bila jam 16.00 WIB atau lebih; Minggu atau libur: hari kerja berikutnya).
create or replace function public.merch_ready_on(p_from timestamptz, p_days int default 10)
returns date language plpgsql stable set search_path = '' as $$
declare start date;
begin
  start := (p_from at time zone 'Asia/Jakarta')::date
    + case when extract(hour from p_from at time zone 'Asia/Jakarta') >= 16 then 1 else 0 end;
  while not public.merch_is_countable(start) loop start := start + 1; end loop;
  return public.merch_add_work_days(start, p_days);
end $$;

-- ---------------------------------------------------------------------------
-- Terima atau tolak oleh mitra
-- ---------------------------------------------------------------------------
alter table public.merch_fulfillments
  add column if not exists decision text not null default 'pending' check (decision in ('pending','accepted','declined','expired')),
  add column if not exists decision_due_at timestamptz not null default now() + interval '24 hours',
  add column if not exists decided_at timestamptz,
  add column if not exists decline_reason text not null default '',
  add column if not exists promised_days int not null default 10,
  add column if not exists ready_on date,
  add column if not exists promised_on date,
  add column if not exists cancelled_at timestamptz,
  add column if not exists proof_requested_at timestamptz,
  add column if not exists cs_flagged_at timestamptz,
  add column if not exists buyer_choice_sent_at timestamptz,
  add column if not exists buyer_choice text check (buyer_choice is null or buyer_choice in ('wait','refund')),
  add column if not exists declined_vendors uuid[] not null default '{}',
  -- Mitra pengganti yang disarankan sistem; pesanan baru pindah setelah pembeli setuju.
  add column if not exists suggested_slot uuid references public.merch_slots(id) on delete set null,
  add column if not exists suggested_at timestamptz;
-- Pesanan yang sudah berjalan dianggap diterima.
update public.merch_fulfillments set decision = 'accepted', decided_at = coalesce(decided_at, updated_at)
 where decision = 'pending';

create or replace function public.merch_fulfillment_decision_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.production_state is distinct from old.production_state and new.decision <> 'accepted' then
    raise exception 'partner has not accepted';
  end if;
  if new.production_state is distinct from old.production_state and new.cancelled_at is not null then
    raise exception 'order cancelled';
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
      ready_on = public.merch_ready_on(now(), promised_days),
      promised_on = public.merch_ready_on(now(), promised_days), updated_at = now() where order_id = p_order;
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

-- Pindah pesanan yang ditolak atau lewat waktu ke mitra pengganti (slot baru). Hanya ke slot yang disarankan sistem,
-- dan dipanggil setelah pembeli setuju. Harga pembeli tidak berubah.
create or replace function public.merch_reassign(p_order uuid, p_new_slot uuid, p_actor uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare f public.merch_fulfillments%rowtype; h public.merch_holds%rowtype; ns public.merch_slots%rowtype; v public.merch_vendors%rowtype;
begin
  select * into f from public.merch_fulfillments where order_id = p_order for update;
  if not found then raise exception 'fulfillment missing'; end if;
  if f.decision not in ('declined','expired') then raise exception 'not reassignable'; end if;
  if f.production_state <> 'accepted' then raise exception 'production started'; end if;
  if f.suggested_slot is null or f.suggested_slot <> p_new_slot then raise exception 'not suggested'; end if;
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
    decided_at = null, decline_reason = '', ready_on = null, promised_on = null, cs_flagged_at = null, buyer_choice_sent_at = null, buyer_choice = null, suggested_slot = null, suggested_at = null, updated_at = now() where order_id = p_order;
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
  if not slot.active or slot.valid_until <= clock_timestamp() or (q.qty < slot.moq and q.followup_of is null) or q.qty > slot.remaining then
    raise exception 'unavailable';
  end if;
  adjusted := (q.unit_idr <> slot.unit_idr) or q.discount_idr > 0 or q.sponsor_idr > 0 or q.rush_idr > 0 or q.surcharge_idr > 0;
  if not adjusted then
    oid := public.merch_reserve(p_buyer, q.id, q.slot_id, q.qty, q.shipping_idr::int,
      slot.unit_idr::bigint * q.qty + q.shipping_idr, q.spec);
  else
    -- Harga resmi Stadione dihitung server dari daftar harga, bukan dari tarif slot mitra; penawaran hanya terbit dari server.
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
    sponsor_idr = q.sponsor_idr, rush_idr = q.rush_idr, surcharge_idr = q.surcharge_idr, needed_by = q.needed_by,
    followup_of = q.followup_of, promised_days = q.promised_days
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
  if o.kind = 'store' then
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
  elsif o.kind in ('single','team') then
    -- Pesanan mitra jersey: tanpa komisi dasar 5%. Stadione memegang selisih harga jual dan harga mitra
    -- (markup, dihitung server saat penawaran dan disimpan di snapshot). Mitra menerima harga sepakatnya penuh.
    base := coalesce(o.subtotal_idr, o.total_idr) - coalesce(o.discount_idr, 0);
    comm := coalesce((o.snapshot->'design'->'pricing'->>'platform_idr')::bigint, 0);
    insert into public.merch_commissions(order_id, kind, base_idr, rate_pct, amount_idr, beneficiary_id)
      values (p_order, 'platform_commission', base, coalesce((o.snapshot->'design'->'pricing'->>'markup_pct')::numeric, 15), comm, null)
      on conflict (order_id, kind) do nothing;
    if comm > 0 then
      insert into public.merch_ledger(order_id, entry_kind, direction, amount_idr, provider_ref)
        values (p_order, 'commission', 'out', comm, 'platform:'||p_order::text)
        on conflict (order_id, entry_kind, provider_ref) do nothing;
    end if;
  end if;
  if o.kind in ('team','store') and o.design_id is not null then
    base := coalesce(o.subtotal_idr, o.total_idr) - coalesce(o.discount_idr, 0);
    insert into public.merch_commissions(order_id, kind, base_idr, rate_pct, amount_idr, beneficiary_id)
    select p_order, 'creator_royalty', base, l.royalty_pct, round(base * l.royalty_pct / 100), l.creator_id
      from public.merch_design_licenses l
     where l.design_id = o.design_id and l.status = 'approved'
    on conflict (order_id, kind) do nothing;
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
-- Hitungan 10 hari berhenti selama menunggu pembeli menyetujui contoh desain
-- ---------------------------------------------------------------------------
create or replace function public.merch_proof_pause()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.proof_asset_id is distinct from old.proof_asset_id and new.proof_asset_id is not null then
    new.proof_requested_at := coalesce(new.proof_requested_at, now());
  end if;
  if new.proof_approved_at is distinct from old.proof_approved_at and new.proof_approved_at is not null
     and new.proof_requested_at is not null then
    if new.ready_on is not null then
      new.ready_on := public.merch_add_work_days(new.ready_on, public.merch_work_days_between(
        (new.proof_requested_at at time zone 'Asia/Jakarta')::date, (new.proof_approved_at at time zone 'Asia/Jakarta')::date));
    end if;
    if new.promised_on is not null then
      new.promised_on := public.merch_add_work_days(new.promised_on, public.merch_work_days_between(
        (new.proof_requested_at at time zone 'Asia/Jakarta')::date, (new.proof_approved_at at time zone 'Asia/Jakarta')::date));
    end if;
    new.proof_requested_at := null;
  end if;
  return new;
end $$;
drop trigger if exists merch_proof_pause on public.merch_fulfillments;
create trigger merch_proof_pause before update on public.merch_fulfillments
  for each row execute function public.merch_proof_pause();

-- ---------------------------------------------------------------------------
-- Pemberitahuan telat: mitra menyodorkan tanggal baru, pembeli setuju atau tidak
-- ---------------------------------------------------------------------------
create table if not exists public.merch_delays (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.merch_orders(id) on delete cascade,
  vendor_id uuid not null references public.merch_vendors(id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 300),
  new_ready_on date not null,
  status text not null default 'proposed' check (status in ('proposed','agreed','disagreed')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists merch_delays_one_open on public.merch_delays(order_id) where status = 'proposed';

create or replace function public.merch_delay_propose(p_order uuid, p_actor uuid, p_new_on date, p_reason text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare f public.merch_fulfillments%rowtype; id uuid;
begin
  select * into f from public.merch_fulfillments where order_id = p_order for update;
  if not found then raise exception 'fulfillment missing'; end if;
  if not exists (select 1 from public.merch_roles r where r.user_id = p_actor and r.vendor_id = f.vendor_id
                   and r.role in ('vendor_owner','vendor_operator')) then raise exception 'forbidden vendor'; end if;
  if f.decision <> 'accepted' or f.ready_on is null or f.production_state in ('shipped','delivered') or f.cancelled_at is not null then
    raise exception 'cannot delay';
  end if;
  if p_new_on <= f.ready_on then raise exception 'date not later'; end if;
  insert into public.merch_delays(order_id, vendor_id, reason, new_ready_on, status)
    values (p_order, f.vendor_id, left(coalesce(p_reason,''), 300), p_new_on, 'proposed') returning merch_delays.id into id;
  return id;
end $$;

create or replace function public.merch_delay_decide(p_delay uuid, p_buyer uuid, p_agree boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare d public.merch_delays%rowtype;
begin
  select * into d from public.merch_delays where id = p_delay for update;
  if not found then raise exception 'delay missing'; end if;
  if not exists (select 1 from public.merch_orders o where o.id = d.order_id and o.buyer_id = p_buyer) then raise exception 'not owner'; end if;
  if d.status <> 'proposed' then raise exception 'already decided'; end if;
  update public.merch_delays set status = case when p_agree then 'agreed' else 'disagreed' end, decided_at = now() where id = d.id;
  if p_agree then update public.merch_fulfillments set ready_on = d.new_ready_on, updated_at = now() where order_id = d.order_id; end if;
  return case when p_agree then 'agreed' else 'disagreed' end;
end $$;

-- ---------------------------------------------------------------------------
-- Potongan dan pengembalian biaya kilat saat pesanan selesai terlambat (dicatat sebagai permintaan refund untuk diproses admin)
-- ---------------------------------------------------------------------------
alter table public.merch_refunds add column if not exists kind text not null default 'buyer'
  check (kind in ('buyer','late_deduction','rush_refund','cancellation'));

create or replace function public.merch_setting(p_key text, p_default numeric)
returns numeric language sql stable set search_path = '' as $$
  select coalesce((select value_num from public.merch_settings where key = p_key), p_default)
$$;

create or replace function public.merch_settle_lateness()
returns trigger language plpgsql set search_path = '' as $$
declare o public.merch_orders%rowtype; d date; late int; agreed boolean; ded bigint := 0; rshare bigint;
begin
  if new.production_state <> 'shipped' or old.production_state = 'shipped' or new.promised_on is null then return new; end if;
  d := (coalesce(new.shipped_at, now()) at time zone 'Asia/Jakarta')::date;
  if d <= new.promised_on and d <= coalesce(new.ready_on, new.promised_on) then return new; end if;
  select * into o from public.merch_orders where id = new.order_id;
  agreed := exists (select 1 from public.merch_delays x where x.order_id = new.order_id and x.status = 'agreed');
  -- Biaya kilat kembali penuh bila janji awal terlewat, juga bila pembeli setuju jadwal baru.
  if o.rush_idr > 0 and d > new.promised_on then
    insert into public.merch_refunds(order_id, amount_idr, reason, status, requested_by, idempotency_key, kind, decision_note)
      values (o.id, o.rush_idr, 'Biaya kilat dikembalikan karena jadwal kilat terlewat', 'requested', o.buyer_id, 'rush:'||o.id::text, 'rush_refund', 'Otomatis dari sistem')
      on conflict (idempotency_key) do nothing;
    select amount_idr into rshare from public.merch_commissions where order_id = o.id and kind = 'rush_share';
    update public.merch_commissions set amount_idr = 0 where order_id = o.id and kind = 'rush_share';
    update public.merch_payouts set gross_idr = gross_idr - o.rush_idr, commission_idr = commission_idr - least(commission_idr, coalesce(rshare, 0)),
      amount_idr = (gross_idr - o.rush_idr) - (commission_idr - least(commission_idr, coalesce(rshare, 0)))
      where order_id = o.id and status in ('pending','held') and gross_idr - o.rush_idr > 0;
  end if;
  -- Potongan keterlambatan: hanya bila pembeli tidak menyetujui jadwal baru; ditanggung mitra.
  if not agreed and d > new.ready_on then
    late := public.merch_work_days_between(new.ready_on, d);
    ded := round(coalesce((o.snapshot->'design'->'pricing'->>'partner_goods_idr')::bigint, o.subtotal_idr - o.discount_idr) * least(public.merch_setting('late_max_pct', 25), late * public.merch_setting('late_pct_per_day', 5)) / 100);
    if ded > 0 then
      insert into public.merch_refunds(order_id, amount_idr, reason, status, requested_by, idempotency_key, kind, decision_note)
        values (o.id, ded, 'Potongan keterlambatan '||late||' hari kerja', 'requested', o.buyer_id, 'late:'||o.id::text, 'late_deduction', 'Otomatis dari sistem; ditanggung mitra')
        on conflict (idempotency_key) do nothing;
      update public.merch_payouts set gross_idr = gross_idr - ded, amount_idr = amount_idr - ded
        where order_id = o.id and status in ('pending','held') and amount_idr - ded > 0;
    end if;
  end if;
  perform public.merch_audit_write(null, 'system', 'lateness_settled', 'merch_orders', o.id::text,
    jsonb_build_object('shipped_on', d, 'promised_on', new.promised_on, 'agreed_delay', agreed, 'deduction_idr', ded));
  return new;
end $$;
drop trigger if exists merch_settle_lateness on public.merch_fulfillments;
create trigger merch_settle_lateness after update of production_state on public.merch_fulfillments
  for each row execute function public.merch_settle_lateness();

-- Refund otomatis (potongan, kilat) tidak menahan pencairan mitra; refund pembeli biasa tetap menahannya.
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
  if r.kind in ('buyer','cancellation') then
    update public.merch_payouts set status = 'held', hold_reason = 'refund '||r.id::text where order_id = o.id and status in ('pending','paid');
  end if;
  if new_ref >= o.total_idr then
    if o.invoice is not null then
      st := public.merch_confirm(o.invoice, o.total_idr, 'refunded');
    else
      update public.merch_orders set state = 'refunded', updated_at = now() where id = o.id;
    end if;
  end if;
  perform public.merch_audit_write(p_admin, 'admin', 'refund_applied', 'merch_orders', o.id::text,
    jsonb_build_object('refund_id', r.id, 'amount_idr', r.amount_idr, 'refunded_idr', new_ref, 'kind', r.kind));
  return 'processed';
end $$;

-- ---------------------------------------------------------------------------
-- Pembatalan: uang kembali penuh hanya sebelum produksi (kain belum dipotong)
-- ---------------------------------------------------------------------------
create or replace function public.merch_cancel_order(p_order uuid, p_buyer uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare o public.merch_orders%rowtype; f public.merch_fulfillments%rowtype; rid uuid;
begin
  select * into o from public.merch_orders where id = p_order for update;
  if not found or o.buyer_id <> p_buyer then raise exception 'not owner'; end if;
  if o.state <> 'paid' or o.refunded_idr > 0 then raise exception 'not cancellable'; end if;
  select * into f from public.merch_fulfillments where order_id = p_order for update;
  if found then
    if f.production_state <> 'accepted' or f.cancelled_at is not null then raise exception 'production started'; end if;
    update public.merch_fulfillments set cancelled_at = now(), updated_at = now() where order_id = p_order;
  end if;
  insert into public.merch_refunds(order_id, amount_idr, reason, status, requested_by, idempotency_key, kind, decision_note)
    values (p_order, o.total_idr, 'Pembatalan oleh pembeli sebelum produksi', 'requested', p_buyer, 'cancel:'||p_order::text, 'cancellation', 'Otomatis: sebelum produksi, uang kembali penuh')
    on conflict (idempotency_key) do update set idempotency_key = excluded.idempotency_key returning id into rid;
  return rid;
end $$;

-- ---------------------------------------------------------------------------
-- Mitra tidak menjawab: CS menindaklanjuti lalu mengirim pilihan ke pembeli (tunggu 24 jam lagi atau uang kembali)
-- ---------------------------------------------------------------------------
create or replace function public.merch_cs_send_choice(p_order uuid, p_admin uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.merch_fulfillments set buyer_choice_sent_at = now(), buyer_choice = null, updated_at = now()
   where order_id = p_order and decision in ('declined','expired');
  if not found then raise exception 'not waiting'; end if;
  perform public.merch_audit_write(p_admin, 'admin', 'cs_send_choice', 'merch_orders', p_order::text, '{}'::jsonb);
end $$;

create or replace function public.merch_buyer_choose(p_order uuid, p_buyer uuid, p_choice text)
returns text language plpgsql security definer set search_path = '' as $$
declare o public.merch_orders%rowtype; f public.merch_fulfillments%rowtype;
begin
  select * into o from public.merch_orders where id = p_order for update;
  if not found or o.buyer_id <> p_buyer then raise exception 'not owner'; end if;
  select * into f from public.merch_fulfillments where order_id = p_order for update;
  if not found or f.buyer_choice_sent_at is null or f.buyer_choice is not null or f.decision not in ('declined','expired') then
    raise exception 'no choice offered';
  end if;
  if p_choice = 'wait' then
    update public.merch_fulfillments set buyer_choice = 'wait', decision = 'pending', decision_due_at = now() + interval '24 hours',
      decided_at = null, cs_flagged_at = null, updated_at = now(),
      declined_vendors = array_remove(declined_vendors, vendor_id) where order_id = p_order;
    return 'wait';
  elsif p_choice = 'refund' then
    update public.merch_fulfillments set buyer_choice = 'refund', updated_at = now() where order_id = p_order;
    insert into public.merch_refunds(order_id, amount_idr, reason, status, requested_by, idempotency_key, kind, decision_note)
      values (p_order, o.total_idr - o.refunded_idr, 'Mitra tidak dapat memproses, pembeli memilih uang kembali', 'requested', p_buyer, 'cs-refund:'||p_order::text, 'cancellation', 'Dari pilihan pembeli setelah tindak lanjut CS')
      on conflict (idempotency_key) do nothing;
    return 'refund';
  end if;
  raise exception 'bad choice';
end $$;
revoke all on function public.merch_delay_propose(uuid,uuid,date,text), public.merch_delay_decide(uuid,uuid,boolean),
  public.merch_cancel_order(uuid,uuid), public.merch_cs_send_choice(uuid,uuid), public.merch_buyer_choose(uuid,uuid,text),
  public.merch_refund_apply(uuid,uuid) from public, anon, authenticated;
grant execute on function public.merch_delay_propose(uuid,uuid,date,text), public.merch_delay_decide(uuid,uuid,boolean),
  public.merch_cancel_order(uuid,uuid), public.merch_cs_send_choice(uuid,uuid), public.merch_buyer_choose(uuid,uuid,text),
  public.merch_refund_apply(uuid,uuid) to service_role;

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

-- ---------------------------------------------------------------------------
-- Hak akses: hanya backend
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['merch_negotiations','merch_partner_drafts','merch_holidays','merch_settings','merch_delays'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
revoke all on function public.merch_partner_decide(uuid,uuid,boolean,text), public.merch_expire_decisions(),
  public.merch_reassign(uuid,uuid,uuid), public.merch_ready_on(timestamptz,int) from public, anon, authenticated;
grant execute on function public.merch_partner_decide(uuid,uuid,boolean,text), public.merch_expire_decisions(),
  public.merch_reassign(uuid,uuid,uuid), public.merch_ready_on(timestamptz,int) to service_role;
