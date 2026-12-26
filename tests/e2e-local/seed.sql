insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000a1','buyer@t.test'),('00000000-0000-0000-0000-0000000000a4','buyer2@t.test'),
 ('00000000-0000-0000-0000-0000000000a2','pa@t.test'),('00000000-0000-0000-0000-0000000000a3','pb@t.test'),
 ('00000000-0000-0000-0000-0000000000a5','admin@t.test') on conflict do nothing;
insert into merch_vendors(id,owner_id,slug,name,status) values
 ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a2','mitra-a','Mitra A','verified'),
 ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a3','mitra-b','Mitra B','verified');
insert into merch_roles(user_id,role,vendor_id) values
 ('00000000-0000-0000-0000-0000000000a2','vendor_owner','00000000-0000-0000-0000-0000000000b1'),
 ('00000000-0000-0000-0000-0000000000a3','vendor_owner','00000000-0000-0000-0000-0000000000b2');
update merch_vendors set rush_min_days=5, standard_days=10 where id in ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2');
insert into merch_vendor_services(id,vendor_id,category,sku,unit_idr,moq,lead_days,active,floor_unit_idr) values
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000b1','Bola','BOLA-A',120000,5,10,true,100000),
 ('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000b2','Bola','BOLA-B',110000,5,10,true,95000);
insert into merch_slots(id,vendor_id,sku,unit_idr,moq,remaining,valid_until,active,service_id) values
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','BOLA-A',120000,5,200,now()+interval '60 days',true,'00000000-0000-0000-0000-0000000000e1'),
 ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000b2','BOLA-B',110000,5,200,now()+interval '60 days',true,'00000000-0000-0000-0000-0000000000e2');
insert into merch_shipping_rates(zone,carrier,service,base_idr,per_unit_idr,etd_min_days,etd_max_days) values ('DIY','JNE','REG',20000,0,2,3);
create table if not exists public.notifications(id uuid primary key default gen_random_uuid(), user_id uuid not null, type text not null, title text not null default '', body text not null default '', link text, channels_used text[] default '{}', metadata jsonb not null default '{}', read_at timestamptz, created_at timestamptz not null default now());
grant all on public.notifications to service_role;
