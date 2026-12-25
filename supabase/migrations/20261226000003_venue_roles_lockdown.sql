-- SECURITY: venue_roles could be written by any venue owner from the browser (anon/authenticated grants + RLS policies
-- that did not restrict the role value). An owner could insert or update a row with role='platform_admin', which many
-- policies and /api/admin/* treat as a platform-wide right, regardless of venue.
-- Every legitimate writer already uses the service role (venue application approval, staff invite accept), so browser
-- sessions get no write access at all. SELECT of own rows stays (policies elsewhere read venue_roles as the user).
-- service_role / SQL as owner are unaffected (BYPASSRLS).
-- ROLLBACK: see supabase/rollback/20261226000003_venue_roles_lockdown_rollback.sql
begin;

drop policy if exists "Venue owners can manage roles" on public.venue_roles;
drop policy if exists "Venue owners can insert roles" on public.venue_roles;
drop policy if exists "Venue owners can update roles" on public.venue_roles;
drop policy if exists "Venue owners can delete roles" on public.venue_roles;

revoke insert, update, delete, truncate, trigger on public.venue_roles from anon, authenticated, public;

-- Defence in depth: a JWT user (auth.uid() not null) can never create or change a platform_admin / owner row,
-- even if a future policy or grant is added by mistake. Service role and migrations (auth.uid() null) are allowed.
create or replace function public.venue_roles_privileged_guard() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    if tg_op in ('INSERT','UPDATE') and new.role in ('platform_admin','owner') then
      raise exception 'role % can only be granted by the server', new.role using errcode = '42501';
    end if;
    if tg_op in ('UPDATE','DELETE') and old.role in ('platform_admin','owner') then
      raise exception 'role % can only be changed by the server', old.role using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists venue_roles_privileged_guard on public.venue_roles;
create trigger venue_roles_privileged_guard before insert or update or delete on public.venue_roles
  for each row execute function public.venue_roles_privileged_guard();

commit;
