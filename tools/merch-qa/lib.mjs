// Tiny assertion + SQL helpers for QA API tests.
import { SHIM_URL, APP_URL } from './env.mjs'

export const results = []
export async function check(name, fn) {
  try {
    await fn()
    results.push({ name, ok: true })
    console.log(`  ok - ${name}`)
  } catch (e) {
    results.push({ name, ok: false, error: e?.stack || String(e) })
    console.log(`  FAIL - ${name}: ${e?.message || e}`)
  }
}
export function assert(cond, msg = 'assertion failed') {
  if (!cond) throw new Error(msg)
}
export function eq(actual, expected, msg = '') {
  if (actual !== expected) throw new Error(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
}
export function includes(hay, needle, msg = '') {
  if (!String(hay).includes(needle)) throw new Error(`${msg} expected to include ${JSON.stringify(needle)}, got ${JSON.stringify(hay)}`)
}
export function summary() {
  const failed = results.filter(r => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
  if (failed.length) { console.log('FAILED:', failed.map(f => f.name).join(', ')); process.exitCode = 1 }
  return failed.length
}

export async function sql(query, params = [], opts = {}) {
  const r = await fetch(`${SHIM_URL}/__qa/sql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-qa-token': process.env.QA_SQL_TOKEN || 'qa-sql-token' },
    body: JSON.stringify({ sql: query, params, ...opts }),
  })
  const data = await r.json().catch(() => null)
  if (!r.ok) throw new Error(`sql failed ${r.status}: ${data?.message || JSON.stringify(data)}`)
  return data.rows
}

export const sleep = ms => new Promise(r => setTimeout(r, ms))
export { SHIM_URL, APP_URL }

/** Wait until a value is produced by an async flow. */
export async function waitFor(fn, timeoutMs = 10_000, stepMs = 150) {
  const start = Date.now()
  let last
  while (Date.now() - start < timeoutMs) {
    last = await fn()
    if (last) return last
    await sleep(stepMs)
  }
  throw new Error('waitFor timeout')
}

export function futureIso(hours = 48) {
  return new Date(Date.now() + hours * 3600_000).toISOString()
}
export function pastIso(hours = 1) {
  return new Date(Date.now() - hours * 3600_000).toISOString()
}
export const randHex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('')
