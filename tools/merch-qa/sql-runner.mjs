// Boots a disposable PGlite (Postgres in WASM) database with the Supabase auth stub
// and every supabase/migrations/*merch*.sql file in order. QA only — never production.
import { readdir, readFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// QA tooling only. Install with `npm i --no-save @electric-sql/pglite`, or point
// PGLITE_MODULE at a local dist/index.js (ESM ignores NODE_PATH).
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

export const AUTH_STUB = `
create schema if not exists auth;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;
alter role service_role bypassrls;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create table if not exists auth.users(
  id uuid primary key,
  email text unique,
  encrypted_password text,
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
`

// Minimal legacy tables touched by the shared DOKU callback so isolation tests run for real.
export const LEGACY_STUB = `
create table if not exists public.venues(id uuid primary key default gen_random_uuid(), name text);
create table if not exists public.bookings(id uuid primary key default gen_random_uuid(), user_id uuid, venue_id uuid, status text default 'pending');
create table if not exists public.payment_records(
  id uuid primary key default gen_random_uuid(), user_id uuid, venue_id uuid, reference_type text not null,
  reference_id uuid not null, amount numeric not null, platform_fee numeric default 0,
  doku_invoice_id text, doku_callback_raw jsonb,
  status text default 'pending' check (status in ('pending','paid','failed','refunded')),
  paid_at timestamptz, created_at timestamptz default now());
create table if not exists public.shifts(id uuid primary key default gen_random_uuid(), venue_id uuid, status text default 'open');
create table if not exists public.pos_transactions(
  id uuid primary key default gen_random_uuid(), shift_id uuid, booking_id uuid, reference_type text not null,
  reference_id uuid not null, amount numeric not null, payment_method text not null,
  payment_details jsonb default '{}', status text default 'completed', created_at timestamptz default now());
create table if not exists public.notifications(id uuid primary key default gen_random_uuid(), user_id uuid, type text, title text, body text, is_read boolean default false, created_at timestamptz default now());
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant usage on schema auth to service_role;
grant all on all tables in schema auth to service_role;
`

export async function openDb({ withLegacy = true } = {}) {
  const db = new PGlite()
  await db.exec(AUTH_STUB)
  if (withLegacy) await db.exec(LEGACY_STUB)
  const dir = join(root, 'supabase/migrations')
  const files = (await readdir(dir)).filter(f => /merch.*\.sql$/.test(f)).sort()
  for (const f of files) {
    const sql = await readFile(join(dir, f), 'utf8')
    try { await db.exec(sql) } catch (e) { throw new Error('migration failed: ' + f + ' :: ' + e.message) }
  }
  await db.exec(`
    grant usage on schema public, auth to service_role;
    grant all on all tables in schema public to service_role;
    grant all on all tables in schema auth to service_role;
  `)
  return { db, files }
}
