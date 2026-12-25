DROP DATABASE IF EXISTS vrt; CREATE DATABASE vrt;
\c vrt
DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN null; END $$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
CREATE TABLE public.venue_roles(id uuid primary key default gen_random_uuid(), user_id uuid not null, venue_id uuid not null, role text not null CHECK (role IN ('platform_admin','owner','manager','staff','coach','member','customer')), unique(user_id,venue_id));
GRANT ALL ON public.venue_roles TO anon, authenticated, service_role;
ALTER TABLE public.venue_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own roles" ON public.venue_roles FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Venue owners can manage roles" ON public.venue_roles FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.venue_roles vr WHERE vr.venue_id = venue_roles.venue_id AND vr.user_id = auth.uid() AND vr.role = 'owner'));
CREATE POLICY "Venue owners can update roles" ON public.venue_roles FOR UPDATE USING (EXISTS (SELECT 1 FROM public.venue_roles vr WHERE vr.venue_id = venue_roles.venue_id AND vr.user_id = auth.uid() AND vr.role = 'owner'));
CREATE POLICY "Venue owners can delete roles" ON public.venue_roles FOR DELETE USING (EXISTS (SELECT 1 FROM public.venue_roles vr WHERE vr.venue_id = venue_roles.venue_id AND vr.user_id = auth.uid() AND vr.role = 'owner'));
-- fixtures: owner O of venue V, victim X
INSERT INTO venue_roles(user_id,venue_id,role) VALUES ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','owner');
\echo '--- BEFORE: owner mints platform_admin for self (expect success = the hole)'
SET ROLE authenticated; SET request.jwt.claim.sub='00000000-0000-0000-0000-0000000000a1';
INSERT INTO venue_roles(user_id,venue_id,role) VALUES ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','platform_admin') ON CONFLICT (user_id,venue_id) DO UPDATE SET role='platform_admin';
SELECT role FROM venue_roles WHERE user_id='00000000-0000-0000-0000-0000000000a1';
RESET ROLE;
UPDATE venue_roles SET role='owner' WHERE user_id='00000000-0000-0000-0000-0000000000a1';
\i ./supabase/migrations/20261226000003_venue_roles_lockdown.sql
\echo '--- AFTER: owner tries same insert (expect permission denied)'
SET ROLE authenticated; SET request.jwt.claim.sub='00000000-0000-0000-0000-0000000000a1';
INSERT INTO venue_roles(user_id,venue_id,role) VALUES ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','platform_admin');
UPDATE venue_roles SET role='platform_admin' WHERE user_id='00000000-0000-0000-0000-0000000000a1';
DELETE FROM venue_roles WHERE user_id='00000000-0000-0000-0000-0000000000a1';
\echo '--- AFTER: select own still works'
SELECT role FROM venue_roles;
RESET ROLE;
\echo '--- AFTER: service_role flows still work (approval -> owner, invite -> staff, admin grant)'
RESET request.jwt.claim.sub; SET ROLE service_role;
INSERT INTO venue_roles(user_id,venue_id,role) VALUES ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000b2','owner') ON CONFLICT (user_id,venue_id) DO UPDATE SET role='owner';
INSERT INTO venue_roles(user_id,venue_id,role) VALUES ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000b1','staff') ON CONFLICT (user_id,venue_id) DO UPDATE SET role='staff';
SELECT count(*) FROM venue_roles;
RESET ROLE;
\echo '--- trigger guard alone (grant re-added by mistake): authenticated owner still cannot mint'
GRANT INSERT, UPDATE, DELETE ON venue_roles TO authenticated;
CREATE POLICY oops ON venue_roles FOR ALL USING (true) WITH CHECK (true);
SET ROLE authenticated; SET request.jwt.claim.sub='00000000-0000-0000-0000-0000000000a1';
INSERT INTO venue_roles(user_id,venue_id,role) VALUES ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000b1','platform_admin');
INSERT INTO venue_roles(user_id,venue_id,role) VALUES ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000b1','staff');
RESET ROLE;
\echo '--- ROLLBACK script applies and restores the old hole'
DROP POLICY oops ON venue_roles;
\i ./supabase/rollback/20261226000003_venue_roles_lockdown_rollback.sql
SELECT count(*) FROM pg_policies WHERE tablename='venue_roles';
