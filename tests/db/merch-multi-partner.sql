-- Tes SQL lokal alur banyak mitra. Jalankan di Postgres 16 kosong setelah menerapkan migrasi merch
-- 20261220000001..3, 20261225000001, 20261225000002, 20261225000011, lalu 20261226000010.
-- Hasil yang diharapkan tercetak sebagai "ok ..."; kegagalan menghentikan skrip (ON_ERROR_STOP).
\set ON_ERROR_STOP on
create or replace function pg_temp.expect_fail(sql text, needle text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if position(needle in sqlerrm) = 0 then raise exception 'wrong error: % (wanted %)', sqlerrm, needle; end if;
    return;
  end;
  raise exception 'expected failure containing %', needle;
end $$;

insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000a1','buyer@t'),('00000000-0000-0000-0000-0000000000a2','v1@t'),('00000000-0000-0000-0000-0000000000a3','v2@t');
insert into merch_vendors(id,owner_id,slug,name,status) values
 ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a2','mitra-satu','Mitra Satu','verified'),
 ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a3','mitra-dua','Mitra Dua','verified');
insert into merch_roles(user_id,role,vendor_id) values
 ('00000000-0000-0000-0000-0000000000a2','vendor_owner','00000000-0000-0000-0000-0000000000b1'),
 ('00000000-0000-0000-0000-0000000000a3','vendor_owner','00000000-0000-0000-0000-0000000000b2');
insert into merch_slots(id,vendor_id,sku,unit_idr,moq,remaining,valid_until,active) values
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','JRS-1',100000,5,100,now()+interval '30 days',true),
 ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000b2','JRS-1',110000,5,100,now()+interval '30 days',true);

-- Penawaran dengan biaya kilat: total harus subtotal + ongkir + kilat, dan tanpa kilat tetap lama.
insert into merch_quotes(id,buyer_id,kind,slot_id,qty,unit_idr,subtotal_idr,shipping_idr,rush_idr,total_idr,promised_days,spec,spec_hash,expires_at)
values ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000a1','single','00000000-0000-0000-0000-0000000000c1',
  10,100000,1000000,20000,250000,1270000,7,'{"revision":1}','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',now()+interval '10 minutes');
select pg_temp.expect_fail($$insert into merch_quotes(buyer_id,kind,slot_id,qty,unit_idr,subtotal_idr,shipping_idr,rush_idr,total_idr,spec,spec_hash,expires_at)
 values ('00000000-0000-0000-0000-0000000000a1','single','00000000-0000-0000-0000-0000000000c1',10,100000,1000000,20000,250000,1020000,'{}','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',now())$$, 'total_rush_chk');
\echo ok total kilat dijaga

select merch_reserve_quote('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000d1') as oid \gset
select (total_idr = 1270000 and rush_idr = 250000 and promised_days = 7) as ok from merch_orders where id = :'oid' \gset
\if :ok \echo ok pesanan membawa kilat dan janji 7 hari \else \echo GAGAL pesanan \quit \endif

update merch_orders set state='paid', paid_at=now(), invoice='SM-'||upper(substr(md5(random()::text),1,24)) where id = :'oid';
select merch_after_paid(:'oid');
select (p.commission_idr = 50000 and p.amount_idr = 1220000 and p.eligible_at is null and p.status = 'pending') as ok
  from merch_payouts p where order_id = :'oid' \gset
-- kind single: tanpa komisi dasar; komisi hanya 20% dari biaya kilat = 50.000
\if :ok \echo ok pencairan: Stadione 50.000 dari kilat, belum layak cair \else \echo GAGAL komisi \quit \endif
select (decision = 'pending' and promised_days = 7 and ready_on is null) as ok from merch_fulfillments where order_id = :'oid' \gset
\if :ok \echo ok fulfillment menunggu keputusan mitra \else \echo GAGAL fulfillment \quit \endif

-- Produksi tidak bisa jalan sebelum mitra menerima
select pg_temp.expect_fail($$update merch_fulfillments set production_state='in_production' where order_id='$$ || :'oid' || $$'$$, 'partner has not accepted');
\echo ok produksi terkunci sebelum diterima

-- Mitra lain tidak boleh menjawab
select pg_temp.expect_fail($$select merch_partner_decide('$$ || :'oid' || $$','00000000-0000-0000-0000-0000000000a3',true,'')$$, 'forbidden vendor');
\echo ok mitra lain ditolak

-- Mitra menolak, lalu pindah ke mitra dua
select merch_partner_decide(:'oid','00000000-0000-0000-0000-0000000000a2',false,'kapasitas penuh') as r \gset
select (:'r' = 'declined') as ok \gset
\if :ok \echo ok ditolak \else \echo GAGAL tolak \quit \endif
select pg_temp.expect_fail($$select merch_reassign('$$ || :'oid' || $$','00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a1')$$, 'not suggested');
\echo ok tidak bisa pindah tanpa saran sistem
update merch_fulfillments set suggested_slot = '00000000-0000-0000-0000-0000000000c1', suggested_at = now() where order_id = :'oid';
select pg_temp.expect_fail($$select merch_reassign('$$ || :'oid' || $$','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1')$$, 'unavailable');
\echo ok tidak bisa dipindah kembali ke mitra yang menolak
update merch_fulfillments set suggested_slot = '00000000-0000-0000-0000-0000000000c2', suggested_at = now() where order_id = :'oid';
select merch_reassign(:'oid','00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a1');
select ((select remaining from merch_slots where id='00000000-0000-0000-0000-0000000000c1') = 100
    and (select remaining from merch_slots where id='00000000-0000-0000-0000-0000000000c2') = 90
    and (select vendor_id from merch_payouts where order_id=:'oid') = '00000000-0000-0000-0000-0000000000b2'
    and (select decision from merch_fulfillments where order_id=:'oid') = 'pending') as ok \gset
\if :ok \echo ok pindah mitra: kapasitas, pencairan, status pending lagi \else \echo GAGAL pindah \quit \endif

-- Mitra dua menerima: tanggal siap dihitung dari saat menerima, 7 hari kilat
select merch_partner_decide(:'oid','00000000-0000-0000-0000-0000000000a3',true,'') as r \gset
select (:'r' = 'accepted' and ready_on = merch_ready_on(decided_at, 7) and promised_on = ready_on) as ok from merch_fulfillments where order_id = :'oid' \gset
\if :ok \echo ok diterima dan tanggal siap terisi \else \echo GAGAL terima \quit \endif

-- Pencairan tidak boleh ditandai paid sebelum barang diterima
select pg_temp.expect_fail($$update merch_payouts set status='paid', paid_at=now() where order_id='$$ || :'oid' || $$'$$, 'not yet eligible');
\echo ok pencairan dikunci sebelum diterima
update merch_fulfillments set production_state='in_production' where order_id = :'oid';
update merch_fulfillments set production_state='qc' where order_id = :'oid';
update merch_fulfillments set production_state='shipped', shipped_at=now() where order_id = :'oid';
update merch_fulfillments set production_state='delivered', delivered_at=now() where order_id = :'oid';
select (eligible_at between now() + interval '2 days 23 hours' and now() + interval '3 days 1 hour') as ok from merch_payouts where order_id = :'oid' \gset
\if :ok \echo ok layak cair 3 hari setelah diterima \else \echo GAGAL eligible \quit \endif
select pg_temp.expect_fail($$update merch_payouts set status='paid', paid_at=now() where order_id='$$ || :'oid' || $$'$$, 'not yet eligible');
update merch_payouts set eligible_at = now() - interval '1 minute' where order_id = :'oid';
update merch_payouts set status='paid', paid_at=now() where order_id = :'oid';
\echo ok dicairkan setelah masa tunggu

-- Kedaluwarsa 24 jam
update merch_fulfillments set decision='pending', decision_due_at = now() - interval '1 minute' where order_id = :'oid';
select count(*) = 1 as ok from merch_expire_decisions() \gset
\if :ok \echo ok pesanan lewat 24 jam ditandai kedaluwarsa \else \echo GAGAL expire \quit \endif

-- Hitungan tanggal sama dengan versi TypeScript (lihat tests/merch/partner-rules.test.ts)
select (merch_ready_on('2027-01-11 10:00+07',10) = '2027-01-22'
    and merch_ready_on('2027-01-11 15:59+07',10) = '2027-01-22'
    and merch_ready_on('2027-01-11 16:00+07',10) = '2027-01-23'
    and merch_ready_on('2027-01-10 09:00+07',10) = '2027-01-22'
    and merch_ready_on('2027-03-01 10:00+07',10) = '2027-03-19'
    and merch_ready_on('2027-01-10 23:30+00',10) = '2027-01-22') as ok \gset
\if :ok \echo ok tanggal siap sama dengan TypeScript (Minggu dan tanggal merah dilewati) \else \echo GAGAL tanggal \quit \endif

-- ===== Skenario baru pada pesanan kedua (kilat 7 hari) =====
insert into merch_quotes(id,buyer_id,kind,slot_id,qty,unit_idr,subtotal_idr,shipping_idr,rush_idr,total_idr,promised_days,spec,spec_hash,expires_at)
values ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000a1','single','00000000-0000-0000-0000-0000000000c1',
  10,100000,1000000,20000,250000,1270000,7,'{"revision":1}','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',now()+interval '10 minutes');
select merch_reserve_quote('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000d2') as o2 \gset
update merch_orders set state='paid', paid_at=now(), invoice='SM-'||upper(substr(md5(random()::text),1,24)) where id = :'o2';
select merch_after_paid(:'o2') \gset
select merch_partner_decide(:'o2','00000000-0000-0000-0000-0000000000a2',true,'') \gset

-- Jeda: contoh dikirim 4 Jan, disetujui 8 Jan: 4 hari kerja (5,6,7,8 Jan) menggeser tanggal
update merch_fulfillments set ready_on='2027-01-22', promised_on='2027-01-22' where order_id = :'o2';
update merch_fulfillments set proof_requested_at='2027-01-04 10:00+07' where order_id = :'o2';
update merch_fulfillments set proof_approved_at='2027-01-08 10:00+07' where order_id = :'o2';
select (ready_on = '2027-01-26' and promised_on = '2027-01-26' and proof_requested_at is null) as ok from merch_fulfillments where order_id = :'o2' \gset
\if :ok \echo ok hitungan berhenti saat menunggu persetujuan contoh \else \echo GAGAL jeda \quit \endif

-- Telat: mitra mengajukan tanggal baru; pembeli tidak setuju
select merch_delay_propose(:'o2','00000000-0000-0000-0000-0000000000a2','2027-02-01','bahan terlambat') as dl \gset
select pg_temp.expect_fail($$select merch_delay_propose('$$ || :'o2' || $$','00000000-0000-0000-0000-0000000000a3','2027-02-02','x')$$, 'forbidden vendor');
select pg_temp.expect_fail($$select merch_delay_decide('$$ || :'dl' || $$','00000000-0000-0000-0000-0000000000a3',true)$$, 'not owner');
select merch_delay_decide(:'dl','00000000-0000-0000-0000-0000000000a1',false) as r \gset
select (:'r' = 'disagreed' and (select ready_on from merch_fulfillments where order_id=:'o2') = '2027-01-26') as ok \gset
\if :ok \echo ok pembeli tidak setuju: tanggal tidak berubah \else \echo GAGAL delay \quit \endif

-- Barang jadi 2 hari kerja setelah janji (26 Jan -> 28 Jan): potongan 2 x 5% dari 1.000.000, kilat kembali penuh
update merch_fulfillments set production_state='in_production' where order_id = :'o2';
update merch_fulfillments set production_state='qc' where order_id = :'o2';
update merch_fulfillments set production_state='shipped', shipped_at='2027-01-28 10:00+07' where order_id = :'o2';
select (select amount_idr from merch_refunds where idempotency_key='late:'||:'o2') = 100000
   and (select amount_idr from merch_refunds where idempotency_key='rush:'||:'o2') = 250000
   and (select amount_idr from merch_payouts where order_id=:'o2') = 1270000 - 50000 - 100000 - 200000 as ok \gset
\if :ok \echo ok telat: potongan 100.000 dan kilat 250.000 kembali; pencairan mitra turun 300.000 \else \echo GAGAL telat \quit \endif
select (select amount_idr from merch_commissions where order_id=:'o2' and kind='rush_share') = 0 as ok \gset
\if :ok \echo ok bagian Stadione dari kilat ikut dikembalikan \else \echo GAGAL komisi kilat \quit \endif

-- Pembatalan: ditolak setelah produksi, bisa sebelum produksi
select pg_temp.expect_fail($$select merch_cancel_order('$$ || :'o2' || $$','00000000-0000-0000-0000-0000000000a1')$$, 'production started');
\echo ok batal ditolak setelah produksi
insert into merch_quotes(id,buyer_id,kind,slot_id,qty,unit_idr,subtotal_idr,shipping_idr,total_idr,spec,spec_hash,expires_at)
values ('00000000-0000-0000-0000-0000000000d3','00000000-0000-0000-0000-0000000000a1','single','00000000-0000-0000-0000-0000000000c1',
  6,100000,600000,20000,620000,'{"revision":1}','cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',now()+interval '10 minutes');
select merch_reserve_quote('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000d3') as o3 \gset
update merch_orders set state='paid', paid_at=now(), invoice='SM-'||upper(substr(md5(random()::text),1,24)) where id = :'o3';
select merch_after_paid(:'o3') \gset
select merch_cancel_order(:'o3','00000000-0000-0000-0000-0000000000a1') as rf \gset
select (select amount_idr from merch_refunds where id=:'rf') = 620000 and (select cancelled_at is not null from merch_fulfillments where order_id=:'o3') as ok \gset
\if :ok \echo ok batal sebelum produksi: refund penuh diminta, produksi dikunci \else \echo GAGAL batal \quit \endif

-- Alur CS: mitra tidak menjawab, CS kirim pilihan, pembeli menunggu lagi
insert into merch_quotes(id,buyer_id,kind,slot_id,qty,unit_idr,subtotal_idr,shipping_idr,total_idr,spec,spec_hash,expires_at)
values ('00000000-0000-0000-0000-0000000000d4','00000000-0000-0000-0000-0000000000a1','single','00000000-0000-0000-0000-0000000000c1',
  6,100000,600000,20000,620000,'{"revision":1}','dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',now()+interval '10 minutes');
select merch_reserve_quote('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000d4') as o4 \gset
update merch_orders set state='paid', paid_at=now(), invoice='SM-'||upper(substr(md5(random()::text),1,24)) where id = :'o4';
select merch_after_paid(:'o4') \gset
select pg_temp.expect_fail($$select merch_cs_send_choice('$$ || :'o4' || $$','00000000-0000-0000-0000-0000000000a1')$$, 'not waiting');
update merch_fulfillments set decision_due_at = now() - interval '1 minute' where order_id = :'o4';
select count(*) from merch_expire_decisions() \gset
select merch_cs_send_choice(:'o4','00000000-0000-0000-0000-0000000000a1') \gset
select merch_buyer_choose(:'o4','00000000-0000-0000-0000-0000000000a1','wait') as r \gset
select (:'r' = 'wait' and decision = 'pending' and decision_due_at > now() + interval '23 hours') as ok from merch_fulfillments where order_id = :'o4' \gset
\if :ok \echo ok CS: pembeli memilih menunggu 24 jam lagi, mitra dapat kesempatan baru \else \echo GAGAL cs \quit \endif
