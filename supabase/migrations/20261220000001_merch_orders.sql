-- Apply to a disposable Supabase branch first. No existing tables altered.
begin;
create table public.merch_orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id),
  quote_id uuid not null unique,
  -- Server snapshot includes vendor, immutable design revision, sizes and pricing.
  snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
  total_idr bigint not null check(total_idr between 1 and 9007199254740991),
  quote_expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  invoice text unique check(invoice ~ '^SM-[A-F0-9]{24}$'),
  state text not null default 'quoted' check(state in ('quoted','creating','pending','paid','expired','refunded')),
  checkout_url text,
  paid_at timestamptz,
  check((state='quoted')=(invoice is null)),
  check(state <> 'paid' or paid_at is not null)
);
create index merch_orders_buyer on public.merch_orders(buyer_id, created_at desc);
create table public.merch_events (
  invoice text not null references public.merch_orders(invoice),
  event text not null check(event in ('paid','expired','refunded')),
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  primary key(invoice,event)
);
alter table public.merch_orders enable row level security;
alter table public.merch_events enable row level security;
revoke all on public.merch_orders,public.merch_events from public,anon,authenticated,service_role;
grant select,insert on public.merch_orders to service_role;
grant update(invoice,state,checkout_url) on public.merch_orders to service_role;
grant select,update(processed_at) on public.merch_events to service_role;

create function public.merch_confirm(p_invoice text, p_total bigint, p_state text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  prior text;
begin
  select state into strict prior from public.merch_orders
    where invoice=p_invoice and total_idr=p_total for update;
  if prior=p_state then return prior; end if;
  if not ((prior in ('creating','pending') and p_state in ('paid','expired','refunded'))
      or (prior='paid' and p_state='refunded')) then
    raise exception 'payment transition requires manual reconciliation';
  end if;
  update public.merch_orders set state=p_state, checkout_url=null,
    paid_at=case when p_state='paid' then now() else paid_at end
    where invoice=p_invoice;
  insert into public.merch_events(invoice,event) values(p_invoice,p_state);
  return p_state;
end;
$$;
revoke all on function public.merch_confirm(text,bigint,text) from public,anon,authenticated;
grant execute on function public.merch_confirm(text,bigint,text) to service_role;
commit;
