-- Cache dan kuota harian untuk estimasi ongkir lewat API pihak ketiga. Aditif; hanya diakses server (service_role).
create table if not exists public.merch_ship_cache (
  key text primary key,
  value jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists public.merch_ship_usage (
  day date primary key,
  hits integer not null default 0
);
alter table public.merch_ship_cache enable row level security;
alter table public.merch_ship_usage enable row level security;
revoke all on public.merch_ship_cache, public.merch_ship_usage from public, anon, authenticated;
grant select, insert, update on public.merch_ship_cache, public.merch_ship_usage to service_role;

-- Satu panggilan = satu hit; menolak bila kuota hari ini habis. Atomik, aman untuk permintaan bersamaan.
create or replace function public.merch_ship_hit(p_limit integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_hits integer;
begin
  insert into public.merch_ship_usage(day, hits) values ((now() at time zone 'Asia/Jakarta')::date, 0) on conflict (day) do nothing;
  update public.merch_ship_usage set hits = hits + 1
    where day = (now() at time zone 'Asia/Jakarta')::date and hits < p_limit returning hits into v_hits;
  return v_hits is not null;
end $$;
revoke all on function public.merch_ship_hit(integer) from public, anon, authenticated;
grant execute on function public.merch_ship_hit(integer) to service_role;
