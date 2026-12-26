-- Daftar harga Stadione yang bisa diubah admin. Pesanan menyimpan harga saat dibuat (snapshot di penawaran),
-- jadi mengubah angka di sini tidak mengubah pesanan lama. Aditif.
create table if not exists public.merch_price_rules (
  code text primary key check (code ~ '^[a-z0-9_.]{3,60}$'),
  label text not null default '',
  amount_idr integer not null check (amount_idr >= 0 and amount_idr <= 100000000),
  effective_from date not null default current_date,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.merch_price_rules(code, label, amount_idr) values
 ('base.atasan.ekonomis','Atasan saja, Ekonomis',95000),('base.atasan.standar','Atasan saja, Standar tim',115000),('base.atasan.premium','Atasan saja, Premium',135000),
 ('base.setelan.ekonomis','Atasan dan celana pendek, Ekonomis',135000),('base.setelan.standar','Atasan dan celana pendek, Standar tim',160000),('base.setelan.premium','Atasan dan celana pendek, Premium',185000),
 ('base.jaket.ekonomis','Jaket, Ekonomis',175000),('base.jaket.standar','Jaket, Standar tim',210000),('base.jaket.premium','Jaket, Premium',245000),
 ('base.jogger.ekonomis','Jogger, Ekonomis',125000),('base.jogger.standar','Jogger, Standar tim',145000),('base.jogger.premium','Jogger, Premium',170000),
 ('base.hoodie.ekonomis','Hoodie, Ekonomis',165000),('base.hoodie.standar','Hoodie, Standar tim',195000),('base.hoodie.premium','Hoodie, Premium',230000),
 ('small_5_7','Tambahan per jersey, pesanan 5 sampai 7 pcs',25000),('small_8_11','Tambahan per jersey, pesanan 8 sampai 11 pcs',15000),
 ('size_step','Tambahan per kenaikan ukuran mulai 2XL',10000),('long_sleeve','Tambahan lengan panjang per jersey',15000),
 ('collar_variation','Tambahan kerah polo atau V per jersey',15000),
 ('extra_bordir','Bordir per titik per jersey',15000),('extra_woven','Label woven per titik per jersey',10000),
 ('extra_patch3d','Patch 3D per titik per jersey',25000),('extra_zip_waterproof','Resleting waterproof per jersey',30000)
on conflict (code) do nothing;
alter table public.merch_price_rules enable row level security;
revoke all on public.merch_price_rules from public, anon, authenticated, service_role;
grant select, insert, update on public.merch_price_rules to service_role;

-- Harga yang disepakati tiap mitra per layanan, produk, dan paket (bagian mitra per jersey).
-- Harga jual pembeli = harga mitra + markup (pengaturan admin), dibulatkan ke atas Rp1.000.
create table if not exists public.merch_partner_prices (
  service_id uuid not null references public.merch_vendor_services(id) on delete cascade,
  item text not null check (item in ('atasan','setelan','jaket','jogger','hoodie')),
  package text not null check (package in ('ekonomis','standar','premium')),
  price_idr integer not null check (price_idr >= 1000 and price_idr <= 100000000),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (service_id, item, package)
);
alter table public.merch_partner_prices enable row level security;
revoke all on public.merch_partner_prices from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.merch_partner_prices to service_role;
insert into public.merch_settings(key, value_num, label) values ('markup_pct', 15, 'Markup Stadione di atas harga mitra (persen)')
  on conflict (key) do nothing;
