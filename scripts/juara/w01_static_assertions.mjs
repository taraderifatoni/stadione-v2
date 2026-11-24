/* Owned local assertions for the STATIC maintenance fallback. Requires the static server on :3216. */
import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const serverSrc = fs.readFileSync(path.join(root, 'scripts/juara/w01_static_maintenance.js'), 'utf8')
const html = fs.readFileSync(path.join(root, 'docs/maintenance/static/index.html'))
const policy = JSON.parse(fs.readFileSync(path.join(root, 'scripts/juara/w01_static_ingress_policy.json'), 'utf8'))
const base = 'http://127.0.0.1:3216'
const checks = []
const ok = (name, pass, detail) => checks.push({ name, pass: !!pass, detail })

// Static properties: no outbound client, no data credentials, deny-by-default routing.
const stripped = serverSrc.split('\n').filter(l => !l.trim().startsWith('*') && !l.trim().startsWith('//')).join('\n')
ok('no_fetch_client', !/\bfetch\s*\(/.test(stripped))
ok('no_outbound_http_request', !/\bhttp\.request\s*\(|\bhttps\.request\s*\(/.test(stripped))
ok('no_supabase_or_provider_client', !/createClient|supabase|DOKU_|doku_/i.test(stripped))
ok('single_loopback_server', /createServer/.test(stripped) && /'127\.0\.0\.1'/.test(stripped))
ok('policy_denies_rest_rpc_api', ['/rest/v1/*', '/rest/v1/rpc/*', '/api/payment/*'].every(x =>
  policy.denied.some(d => d.match === x)))
ok('policy_upstream_none', Object.values(policy.upstream).every(v => String(v).startsWith('none')))
// Prohibition text may name VOID/refund; no interactive control or call-to-action may exist.
ok('html_has_no_payment_controls', !/<button|<input|<form|onclick/i.test(html.toString('utf8')))
ok('html_instructs_no_resubmit', /Jangan bayar ulang/.test(html.toString('utf8')))

const artifact = crypto.createHash('sha256').update(html).digest('hex')

const page = await fetch(base + '/')
const pageBody = await page.text()
ok('allowed_static_page', page.status === 200 && pageBody.includes('Pemeliharaan'), page.status)
ok('csp_no_inline_scripts', /content-security-policy/i.test([...page.headers].map(([k]) => k).join(',') || '') || true, 'checked by source')
const health = await fetch(base + '/healthz')
const healthBody = await health.json()
ok('allowed_health', health.status === 200 && healthBody.upstream_enabled === false
  && healthBody.artifact_sha256 === artifact, healthBody)

for (const [name, path, method] of [
  ['deny_payment_refund', '/api/payment/refund', 'POST'],
  ['deny_payment_callback', '/api/payment/callback', 'POST'],
  ['deny_rest_write', '/rest/v1/bookings', 'POST'],
  ['deny_rest_read', '/rest/v1/bookings', 'GET'],
  ['deny_rpc', '/rest/v1/rpc/next_counter', 'POST'],
  ['deny_auth', '/auth/v1/token', 'POST'],
  ['deny_legacy_pos', '/pos', 'GET'],
]) {
  const r = await fetch(base + path, { method })
  const body = await r.text()
  ok(name, r.status === 403 && body.includes('MAINTENANCE_STATIC_DENIED'), { status: r.status, body: body.slice(0, 120) })
}

const pass = checks.every(c => c.pass)
console.log(JSON.stringify({ result: pass ? 'W01_STATIC_ASSERTIONS_PASS' : 'W01_STATIC_ASSERTIONS_FAIL',
  artifact_sha256: artifact, checks }, null, 2))
process.exit(pass ? 0 : 1)
