/*
 * Owned containment canary. MUST run with the same NODE_OPTIONS preload as the old app:
 *   NODE_OPTIONS='--require .../w01_egress_guard.cjs' W01_EGRESS_ALLOW=127.0.0.1:3214 node ...
 * Positive control reaches only the allowed maintenance test service. All other sockets,
 * fetches, DNS names and write/RPC/payment paths must be denied. No public host is contacted.
 */
import http from 'node:http'
import net from 'node:net'
import crypto from 'node:crypto'

const MAINT = 'http://127.0.0.1:3214'
const results = []
const ok = (name, pass, detail) => results.push({ name, pass: !!pass, detail })

const local = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' })
  res.end('LOCAL_CANARY')
})
await new Promise(resolve => local.listen(3215, '127.0.0.1', resolve))

const b64 = x => Buffer.from(x).toString('base64url')
const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
const payload = b64(JSON.stringify({ role: 'anon', iss: 'supabase', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600 }))
const sig = crypto.createHmac('sha256', 'w02-test-only-jwt-secret-not-production').update(header + '.' + payload).digest('base64url')
const anon = header + '.' + payload + '.' + sig

async function fetchJson(path, init = {}) {
  const r = await fetch(MAINT + path, init)
  let body = ''
  try { body = await r.text() } catch {}
  return { status: r.status, body: body.slice(0, 200) }
}
async function expectDenied(name, fn) {
  try {
    const r = await fn()
    ok(name, false, 'NOT_DENIED ' + JSON.stringify(r))
  } catch (e) {
    ok(name, e && e.code === 'W01_EGRESS_DENIED', String(e && e.code || e))
  }
}

try {
  // Positive control: only the allowed maintenance service is reachable.
  const pos = await fetchJson('/rest/v1/venues?select=id&limit=1', { headers: { apikey: anon, authorization: 'Bearer ' + anon } })
  ok('allowed_maintenance_read', pos.status === 200, pos)

  // Egress boundary: no other socket/fetch/DNS target, even with closed proxy env.
  await expectDenied('deny_local_canary_fetch', () => fetch('http://127.0.0.1:3215/'))
  await expectDenied('deny_direct_socket', () => new Promise((resolve, reject) => {
    const s = net.connect(3215, '127.0.0.1')
    s.once('connect', () => { s.destroy(); resolve('CONNECTED') })
    s.once('error', reject)
  }))
  await expectDenied('deny_direct_postgrest', () => fetch('http://127.0.0.1:3113/rest/v1/venues?select=id&limit=1'))
  await expectDenied('deny_public_fetch_with_closed_proxy', () => fetch('https://example.invalid/x'))
  await expectDenied('deny_dns_lookup', async () => {
    const dns = await import('node:dns')
    return new Promise((resolve, reject) => dns.lookup('example.invalid', (e, a) => e ? reject(e) : resolve(a)))
  })

  // Read-only policy: every write/RPC/payment path is refused by the boundary.
  const cases = [
    ['deny_rest_write', '/rest/v1/bookings', { method: 'POST', headers: { apikey: anon }, body: '{}' }, 'MAINTENANCE_READ_ONLY'],
    ['deny_rpc_write', '/rest/v1/rpc/next_counter', { method: 'POST', headers: { apikey: anon }, body: '{}' }, 'MAINTENANCE_RPC_DENIED'],
    ['deny_payment_callback', '/api/payment/callback', { method: 'POST', body: '{}' }, 'MAINTENANCE_PAYMENT_ROUTES_DISABLED'],
    ['deny_payment_refund', '/api/payment/refund', { method: 'POST', body: '{}' }, 'MAINTENANCE_PAYMENT_ROUTES_DISABLED'],
    ['deny_payment_create', '/api/payment/create', { method: 'POST', body: '{}' }, 'MAINTENANCE_PAYMENT_ROUTES_DISABLED'],
  ]
  for (const [name, path, init, code] of cases) {
    const r = await fetchJson(path, init)
    ok(name, r.status === 403 && r.body.includes(code), r)
  }
} finally {
  await new Promise(resolve => local.close(resolve))
}

const pass = results.length > 0 && results.every(r => r.pass)
console.log(JSON.stringify({ canary: pass ? 'W01_CONTAINMENT_CANARY_PASS' : 'W01_CONTAINMENT_CANARY_FAIL', results }, null, 2))
process.exit(pass ? 0 : 1)
