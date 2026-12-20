// Shared QA environment for the merch E2E stack. Reads the existing .env.local
// (values never printed) and overrides only addresses/keys used by local fakes.
// Nothing here is production configuration.
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
export const APP_PORT = Number(process.env.QA_APP_PORT || 3210)
export const SHIM_PORT = Number(process.env.QA_SHIM_PORT || 3199)
export const DOKU_PORT = Number(process.env.QA_DOKU_PORT || 3198)
export const APP_URL = `http://localhost:${APP_PORT}`
export const SHIM_URL = `http://127.0.0.1:${SHIM_PORT}`
export const DOKU_BASE = `http://127.0.0.1:${DOKU_PORT}`
export const DOKU_CLIENT = 'qa-doku-client'
export const DOKU_SECRET = 'qa-doku-secret'
export const CHECKOUT_HOST = 'checkout.qa.stadione.test'
export const WORKER_SECRET = 'qa-worker-secret'
export const ADMIN_EMAIL = 'admin@qa.merch.test'
export const PGLITE_MODULE = process.env.PGLITE_MODULE || '/tmp/opencode/merch-test/node_modules/@electric-sql/pglite/dist/index.js'

export function readDotEnv() {
  const file = join(ROOT, '.env.local')
  const out = {}
  if (!existsSync(file)) return out
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const i = t.indexOf('=')
    if (i < 0) continue
    let v = t.slice(i + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    out[t.slice(0, i).trim()] = v
  }
  return out
}

export function qaEnv(extra = {}) {
  const dot = readDotEnv()
  return {
    ...process.env,
    ...dot,
    NEXT_PUBLIC_SUPABASE_URL: SHIM_URL,
    NEXT_PUBLIC_SITE_URL: APP_URL,
    DOKU_CLIENT_ID: DOKU_CLIENT,
    DOKU_SECRET_KEY: DOKU_SECRET,
    DOKU_API_BASE: DOKU_BASE,
    DOKU_ENVIRONMENT: 'sandbox',
    MERCH_CHECKOUT: 'enabled',
    MERCH_CHECKOUT_HOST: CHECKOUT_HOST,
    MERCH_ADMIN_EMAILS: ADMIN_EMAIL,
    MERCH_WORKER_SECRET: WORKER_SECRET,
    PGLITE_MODULE,
    ...extra,
  }
}
