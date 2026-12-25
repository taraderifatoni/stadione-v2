-- Restores the previous (insecure) behaviour. Only for an emergency rollback.
begin;
drop trigger if exists venue_roles_privileged_guard on public.venue_roles;
drop function if exists public.venue_roles_privileged_guard();
grant insert, update, delete on public.venue_roles to anon, authenticated;
create policy "Venue owners can manage roles" on public.venue_roles for insert
  with check (exists (select 1 from public.venue_roles vr where vr.venue_id = venue_roles.venue_id and vr.user_id = auth.uid() and vr.role = 'owner'));
create policy "Venue owners can update roles" on public.venue_roles for update
  using (exists (select 1 from public.venue_roles vr where vr.venue_id = venue_roles.venue_id and vr.user_id = auth.uid() and vr.role = 'owner'));
create policy "Venue owners can delete roles" on public.venue_roles for delete
  using (exists (select 1 from public.venue_roles vr where vr.venue_id = venue_roles.venue_id and vr.user_id = auth.uid() and vr.role = 'owner'));
commit;
