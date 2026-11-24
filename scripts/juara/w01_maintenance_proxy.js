// Dedicated MAINTENANCE / read-only boundary for the pinned old app.
// Only authentication + explicit GET reads reach the owned test services.
// All writes, REST/RPC mutations and legacy payment routes are denied here, not merely uncalled.
const http = require('node:http')
const fs = require('node:fs')
const PORT = 3214
const AUTH_PORT = Number(process.env.POS_AUTH_PORT || 13999)
const REST_PORT = Number(process.env.POS_REST_PORT || 13113)
const LEDGER = process.env.W01_MAINTENANCE_LEDGER || ''
const READ_TABLES = new Set(['venues','venue_roles','courts','court_slots','pricing_rules','shifts',
  'bookings','pos_transactions','payment_records','invoices','payment_intents','refunds'])
const AUTH_ALLOW = new Set(['/auth/v1/token','/auth/v1/user'])

function log(entry) {
  if (!LEDGER) return
  try { fs.appendFileSync(LEDGER, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n') } catch {}
}
function deny(res, code, reason, path) {
  log({ decision: 'deny', code, reason, path })
  res.writeHead(code, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ error: reason, code }))
}
function forward(req, res, port, path) {
  log({ decision: 'allow', port, path, method: req.method })
  const up = http.request({ host: '127.0.0.1', port, method: req.method, path,
    headers: { ...req.headers, host: `127.0.0.1:${port}`, connection: 'close' },
    agent: false, timeout: 8000 }, r => {
    res.writeHead(r.statusCode || 502, { ...r.headers,
      'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,OPTIONS' })
    r.pipe(res)
  })
  up.on('timeout', () => up.destroy(new Error('maintenance_upstream_timeout')))
  up.on('error', e => {
    if (res.headersSent) return res.end()
    res.writeHead(502, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'maintenance_upstream', message: e.message }))
  })
  req.pipe(up)
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost')
  const p = u.pathname
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,OPTIONS' })
    return res.end()
  }
  // Legacy payment routes are disabled at the boundary; not merely hidden in the UI.
  if (p.startsWith('/api/payment/')) return deny(res, 403, 'MAINTENANCE_PAYMENT_ROUTES_DISABLED', p)
  // Deny-by-default for every other app route (callback, checkin, staff, admin, juara, ...).
  // D6 write-surface review shows these write directly to DB/RPC outside payment routes.
  if (p.startsWith('/api/') || p.startsWith('/staff/') || p.startsWith('/admin/') || p.startsWith('/juara/')) {
    return deny(res, 403, 'MAINTENANCE_MUTATION_ROUTES_DISABLED', p)
  }
  if (p.startsWith('/auth/v1/')) {
    if (AUTH_ALLOW.has(p) && (p.endsWith('/token') ? req.method === 'POST' : req.method === 'GET')) {
      return forward(req, res, AUTH_PORT, p.slice('/auth/v1'.length) + u.search)
    }
    return deny(res, 403, 'MAINTENANCE_AUTH_PATH_DENIED', p)
  }
  if (p.startsWith('/rest/v1/')) {
    const table = p.slice('/rest/v1/'.length).split('/')[0].split('?')[0]
    if (table === 'rpc') return deny(res, 403, 'MAINTENANCE_RPC_DENIED', p)
    if (!READ_TABLES.has(table)) return deny(res, 403, 'MAINTENANCE_TABLE_DENIED', table)
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return deny(res, 403, 'MAINTENANCE_READ_ONLY', table)
    }
    return forward(req, res, REST_PORT, p.slice('/rest/v1/'.length) + u.search)
  }
  return deny(res, 403, 'MAINTENANCE_PATH_NOT_ALLOWED', p)
}).listen(PORT, '127.0.0.1', () =>
  console.log('W01 maintenance read-only proxy :' + PORT + ' REST=' + REST_PORT + ' AUTH=' + AUTH_PORT))
