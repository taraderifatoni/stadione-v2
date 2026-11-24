/*
 * Standalone STATIC maintenance fallback. No Next app, no Supabase/PostgREST, no provider,
 * no credentials, no outbound HTTP client. Only local static page + health are served.
 * Every other method/path is denied here; the activation ingress must enforce the same policy.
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

function log(entry) {
  if (!LEDGER) return
  try { fs.appendFileSync(LEDGER, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n') } catch {}
}
function deny(res, pathname, method) {
  log({ decision: 'deny', path: pathname, method })
  res.writeHead(403, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify({ error: 'MAINTENANCE_STATIC_DENIED', path: pathname, method }))
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost')
  const p = u.pathname
  const method = req.method || 'GET'
  if (method !== 'GET' && method !== 'HEAD') return deny(res, p, method)
  if (p === '/') {
    log({ decision: 'allow', path: p, method, artifact_sha256: sha256 })
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; form-action 'none'" })
    return res.end(method === 'HEAD' ? undefined : html)
  }
  if (p === '/healthz') {
    log({ decision: 'allow', path: p, method })
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    return res.end(JSON.stringify({ ok: true, mode: 'static-maintenance', artifact_sha256: sha256,
      upstream_enabled: false, mutating_paths_enabled: false }))
  }
  return deny(res, p, method)
}).listen(PORT, '127.0.0.1', () =>
  console.log('W01_STATIC_MAINTENANCE port=' + PORT + ' sha256=' + sha256 + ' upstream=none'))
