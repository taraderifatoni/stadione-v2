-- Tes SQL chat dan mediasi. Jalankan setelah tests/db/merch-multi-partner.sql (memakai pesanan dari sana)
-- dan migrasi 20261226000011 serta 20261226000012.
\set ON_ERROR_STOP on
create or replace function pg_temp.expect_fail(sql text, needle text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if position(needle in sqlerrm) = 0 then raise exception 'wrong error: % (wanted %)', sqlerrm, needle; end if;
    return;
  end;
  raise exception 'expected failure containing %', needle;
end $$;

select id as oid, buyer_id as bid from merch_orders order by created_at limit 1 \gset
insert into merch_messages(order_id,sender_id,sender_role,body,raw_body,masked,mask_kinds)
 values (:'oid',:'bid','buyer','hubungi [kontak disembunyikan]','hubungi 081234567890',true,'{telepon}');
select pg_temp.expect_fail($$insert into merch_messages(order_id,sender_id,sender_role,body) values ('$$||:'oid'||$$',gen_random_uuid(),'hacker','x')$$, 'sender_role');
select pg_temp.expect_fail($$insert into merch_messages(order_id,sender_id,sender_role,body) values ('$$||:'oid'||$$',gen_random_uuid(),'buyer','')$$, 'body');
\echo ok chat tersimpan dan peran dijaga
select (select count(*) from information_schema.role_table_grants where table_name='merch_messages' and grantee in ('anon','authenticated','PUBLIC')) = 0 as ok \gset
\if :ok \echo ok chat tertutup untuk anon dan authenticated \else \echo GAGAL hak akses chat \quit \endif

insert into merch_mediations(order_id,opened_by,reason,preferred_at) values (:'oid',:'bid','Lainnya',now()+interval '2 days');
select pg_temp.expect_fail($$insert into merch_mediations(order_id,opened_by,reason,preferred_at) values ('$$||:'oid'||$$',gen_random_uuid(),'Lainnya',now())$$, 'merch_mediations_one_open');
update merch_mediations set status='done' where order_id=:'oid';
insert into merch_mediations(order_id,opened_by,reason,preferred_at) values (:'oid',:'bid','Lainnya',now()+interval '3 days');
\echo ok satu mediasi aktif per pesanan
