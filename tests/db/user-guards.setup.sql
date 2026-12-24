CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('request.jwt.claim.role', true) $$;
CREATE TABLE public.venue_roles(venue_id uuid, user_id uuid, role text);
CREATE TABLE public.bookings(id uuid primary key default gen_random_uuid(), venue_id uuid, user_id uuid, status text default 'pending', final_price numeric, updated_at timestamptz);
CREATE TABLE public.members(id uuid primary key default gen_random_uuid(), user_id uuid, venue_id uuid, plan_id uuid, status text default 'active' CHECK (status IN ('active','frozen','cancelled','expired')), start_date date default now(), end_date date default now(), frozen_until date, freeze_count int default 0);
CREATE TABLE public.member_visit_packages(id uuid primary key default gen_random_uuid(), member_id uuid, remaining_visits int);
