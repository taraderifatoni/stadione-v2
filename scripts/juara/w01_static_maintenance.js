/*
 * Standalone STATIC maintenance fallback. No Next app, no Supabase/PostgREST, no provider,
 * no credentials, no outbound HTTP client. Only exact raw '/' and '/healthz' origin-form targets
 * are served. Every other target/method is denied BEFORE URL normalization, so traversal,
 * absolute-form, network-path and malformed targets cannot be rewritten into an allowed path.
 */
const http = require('node:http')
const fs = require('node:fs')
const crypto = require('node:crypto')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const HTML = path.join(ROOT, 'docs/maintenance/static/index.html')
const PORT = Number(process.env.W01_STATIC_PORT || 3216)
const LEDGER = process.env.W01_STATIC_LEDGER || ''
const html = fs.readFileSync(HTML)
const sha256 = crypto.createHash('sha256').update(html).digest('hex')
const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; form-action 'none'"

function log(entry) {
  if (!LEDGER) return
  try { fs.appendFileSync(LEDGER, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n') } catch {}
}
function deny(res, raw, method, code, reason) {
  log({ decision: 'deny', raw_target: raw, method, reason })
  if (res.headersSent) return res.end()
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store', 'content-security-policy': CSP })
  res.end(JSON.stringify({ error: reason, raw_target: raw, method }))
}

http.createServer((req, res) => {
  const raw = req.url || ''
  const method = req.method || 'GET'
  try {
    // Strict raw origin-form allowlist. Query strings, encoded/traversal variants, absolute-form
    // URLs, network-path targets and malformed targets are all rejected before normalization.
    if (raw !== '/' && raw !== '/healthz') return deny(res, raw, method, 403, 'MAINTENANCE_STATIC_DENIED')
    if (method !== 'GET' && method !== 'HEAD') return deny(res, raw, method, 403, 'MAINTENANCE_STATIC_DENIED')
    if (raw === '/') {
      log({ decision: 'allow', raw_target: raw, method, artifact_sha256: sha256 })
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
        'content-security-policy': CSP })
      return res.end(method === 'HEAD' ? undefined : html)
    }
    log({ decision: 'allow', raw_target: raw, method })
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store', 'content-security-policy': CSP })
    return res.end(JSON.stringify({ ok: true, mode: 'static-maintenance', artifact_sha256: sha256,
      upstream_enabled: false, mutating_paths_enabled: false, process_pid: process.pid }))
  } catch (e) {
    return deny(res, raw, method, 400, 'MALFORMED_REQUEST_TARGET')
  }
}).listen(PORT, '127.0.0.1', () =>
  console.log('W01_STATIC_MAINTENANCE port=' + PORT + ' pid=' + process.pid + ' sha256=' + sha256 + ' upstream=none'))
