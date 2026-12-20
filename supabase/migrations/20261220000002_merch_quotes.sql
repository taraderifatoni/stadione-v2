-- Backend-only one-payer orders. Rates are fixed IDR, entered by approved operations.
begin;
create table public.merch_slots(
 id uuid primary key default gen_random_uuid(),
 vendor_id uuid not null,
 sku text not null,
 unit_idr integer not null check(unit_idr>0),
 moq integer not null check(moq>0),
 remaining integer not null check(remaining>=0),
 valid_until timestamptz not null,
 active boolean not null default false
);
create table public.merch_holds(
 order_id uuid primary key references public.merch_orders(id),
 slot_id uuid not null references public.merch_slots(id),
 qty integer not null check(qty>0),
 released_at timestamptz
);
alter table public.merch_slots enable row level security;
alter table public.merch_holds enable row level security;
revoke all on public.merch_slots,public.merch_holds from public,anon,authenticated,service_role;
grant select on public.merch_slots,public.merch_holds to service_role;

-- p_quote is a stable server idempotency key. Backend checks actual address,
-- carrier, revision, approved design, roster, slot SKU and owner before calling.
create function public.merch_reserve(p_buyer uuid,p_quote uuid,p_slot uuid,p_qty integer,
 p_shipping integer,p_expected bigint,p_snapshot jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 slot public.merch_slots%rowtype;
 existing public.merch_orders%rowtype;
 oid uuid;
 total bigint;
begin
 if p_buyer is null or p_quote is null or p_shipping is null or p_shipping<0 or
 p_qty is null or p_qty not between 1 and 10000 or p_snapshot is null or
 jsonb_typeof(p_snapshot)<>'object' or coalesce(p_snapshot->>'revision','')='' then
 raise exception 'invalid quote'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_quote::text,0));
 select * into existing from public.merch_orders where quote_id=p_quote;
 if found then
 if existing.buyer_id=p_buyer and existing.total_idr=p_expected and existing.snapshot->'design'=p_snapshot
 and (existing.snapshot->>'shipping')::integer=p_shipping
 and exists(select 1 from public.merch_holds where order_id=existing.id and qty=p_qty and slot_id=p_slot)
 then return existing.id; end if;
 raise exception 'quote conflict';
 end if;
 select * into strict slot from public.merch_slots where id=p_slot for update;
 if not slot.active or slot.valid_until<=clock_timestamp() or p_qty<slot.moq or p_qty>slot.remaining
 then raise exception 'unavailable'; end if;
 total:=slot.unit_idr::bigint*p_qty+p_shipping;
 if total is distinct from p_expected then raise exception 'requote'; end if;
 update public.merch_slots set remaining=remaining-p_qty where id=p_slot;
 insert into public.merch_orders(buyer_id,quote_id,total_idr,quote_expires_at,snapshot)
 values(p_buyer,p_quote,total,least(slot.valid_until,clock_timestamp()+interval '15 minutes'),
 jsonb_build_object('design',p_snapshot,'vendor',slot.vendor_id,'sku',slot.sku,
 'unit',slot.unit_idr,'qty',p_qty,'shipping',p_shipping)) returning id into oid;
 insert into public.merch_holds(order_id,slot_id,qty) values(oid,p_slot,p_qty);
 return oid;
end;
$$;
-- Never release an ambiguous pending payment. Expired unclaimed quotes
-- cannot enter checkout because quote_expires_at is checked there as well.
create function public.merch_release(p_order uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare h public.merch_holds%rowtype;
begin
 perform 1 from public.merch_orders where id=p_order and
 (state='expired' or (state='quoted' and quote_expires_at<=now())) for update;
 if not found then return false; end if;
 update public.merch_holds set released_at=now() where order_id=p_order
 and released_at is null returning * into h;
 if not found then return false; end if;
 update public.merch_slots set remaining=remaining+h.qty where id=h.slot_id;
 return true;
end;
$$;
revoke all on function public.merch_reserve(uuid,uuid,uuid,integer,integer,bigint,jsonb),public.merch_release(uuid) from public,anon,authenticated;
grant execute on function public.merch_reserve(uuid,uuid,uuid,integer,integer,bigint,jsonb),public.merch_release(uuid) to service_role;
commit;
