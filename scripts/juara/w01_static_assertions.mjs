/* Owned local assertions for the STATIC maintenance fallback. Requires the static server on :3216. */
import fs from 'node:fs'
import http from 'node:http'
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

// Static properties: no outbound client, no data credentials, deny-before-normalize routing.
const stripped = serverSrc.split('\n').filter(l => !l.trim().startsWith('*') && !l.trim().startsWith('//')).join('\n')
ok('no_fetch_client', !/\bfetch\s*\(/.test(stripped))
ok('no_outbound_http_request', !/\bhttp\.request\s*\(|\bhttps\.request\s*\(/.test(stripped))
ok('no_supabase_or_provider_client', !/createClient|supabase|DOKU_|doku_/i.test(stripped))
ok('single_loopback_server', /createServer/.test(stripped) && /'127\.0\.0\.1'/.test(stripped))
ok('raw_allowlist_before_url_parse', stripped.includes("raw !== '/' && raw !== '/healthz'")
  && !/new\s+URL\s*\(/.test(stripped))
ok('policy_distinguishes_activation_from_local',
  !!policy.activation_ingress_contract && String(policy.executed_local_behavior.rewrites).startsWith('NONE'))
ok('policy_denies_rest_rpc_api', ['/api/**', '/rest/v1/**', '/rest/v1/rpc/**'].every(x =>
  policy.activation_ingress_contract.deny_first.some(d => d.includes(x))))
ok('policy_upstream_none', Object.values(policy.upstream).every(v => String(v).startsWith('none')))
ok('html_has_no_interactive_controls', !/<button|<input|<form|onclick/i.test(html.toString('utf8')))
ok('html_instructs_no_resubmit', /Jangan bayar ulang/.test(html.toString('utf8')))

function cspDirectives(header) {
  const h = String(header || '')
  return {
    default_none: /default-src\s+'none'/.test(h),
    img_none: /img-src\s+'none'/.test(h),
    form_none: /form-action\s+'none'/.test(h),
    no_remote_script: !/script-src\s+[^;]*https?:/.test(h) && !/script-src\s+'unsafe-inline'/.test(h),
  }
}
function cspPass(d) { return Object.values(d).every(Boolean) }

const artifact = crypto.createHash('sha256').update(html).digest('hex')

const page = await fetch(base + '/')
const pageBody = await page.text()
const pageCsp = page.headers.get('content-security-policy')
ok('allowed_static_page', page.status === 200 && pageBody.includes('Pemeliharaan'), page.status)
const cspActual = cspDirectives(pageCsp)
ok('csp_actual_directives', cspPass(cspActual), { header: pageCsp, directives: cspActual })
// Local negative control: a weakened CSP must FAIL the same assertion.
const cspWeak = cspDirectives("default-src *; script-src 'unsafe-inline'")
ok('csp_negative_control_fails', !cspPass(cspWeak), cspWeak)

const health = await fetch(base + '/healthz')
const healthBody = await health.json()
const expectedPid = Number(process.env.W01_STATIC_EXPECTED_PID || 0)
ok('allowed_health', health.status === 200 && healthBody.upstream_enabled === false
  && healthBody.artifact_sha256 === artifact, healthBody)
ok('health_same_pid', expectedPid > 0 && healthBody.process_pid === expectedPid,
  { expected: expectedPid, actual: healthBody.process_pid })

function rawRequest(target, method = 'GET') {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port: 3216, path: target, method, timeout: 5000 },
      res => {
        let body = ''
        res.on('data', c => { body += c })
        res.on('end', () => resolve({ status: res.statusCode, body: body.slice(0, 160) }))
      })
    r.on('timeout', () => r.destroy(new Error('timeout')))
    r.on('error', reject)
    r.end()
  })
}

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
  ok(name, r.status === 403 && body.includes('MAINTENANCE_STATIC_DENIED'), { status: r.status, body })
}

// Raw origin-form targets: no normalization or crash, no query acceptance.
for (const target of ['//[', '/api/../', '/%61pi/payment/refund', '/?x=1',
  'http://127.0.0.1:3216/api/payment/refund', '/healthz?x=1']) {
  let result
  try { result = await rawRequest(target) } catch (e) { result = { status: 0, body: String(e) } }
  ok('raw_denied:' + target, result.status === 403 || result.status === 400, result)
}

// Same-PID survival proof after malformed requests.
const after = await fetch(base + '/healthz')
const afterBody = await after.json()
ok('health_after_malformed_same_pid', after.status === 200 && afterBody.process_pid === expectedPid,
  { status: after.status, pid: afterBody.process_pid, expected: expectedPid })

const pass = checks.length > 0 && checks.every(c => c.pass)
console.log(JSON.stringify({ result: pass ? 'W01_STATIC_ASSERTIONS_PASS' : 'W01_STATIC_ASSERTIONS_FAIL',
  artifact_sha256: artifact, process_pid: expectedPid, checks }, null, 2))
process.exit(pass ? 0 : 1)
