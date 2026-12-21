// Local mock of the DOKU SNAP HTTP API for QA tests. NOT affiliated with DOKU
// and never used against the real DOKU network. Verifies the client signature
// the same way DOKU would and lets tests flip invoice status via /__mock/*.
//
// Run standalone: node tools/merch-qa/mock-doku.mjs
// Or import { startMockDoku } from './mock-doku.mjs'
import http from 'node:http'
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

export const sha256Base64 = text => createHash('sha256').update(text).digest('base64')
export const hmacBase64 = (secret, text) => createHmac('sha256', secret).update(text).digest('base64')

/** Build DOKU SNAP request headers matching src/lib/doku/client.ts. */
export function dokuHeaders({ method, path, body, secret, clientId }) {
  const requestId = randomUUID()
  const timestamp = new Date().toISOString().replace(/\.\d{3}/, '')
  const lines = [`Client-Id:${clientId}`, `Request-Id:${requestId}`, `Request-Timestamp:${timestamp}`, `Request-Target:${path}`]
  if (method === 'POST' && body) lines.push(`Digest:${sha256Base64(body)}`)
  const signature = 'HMACSHA256=' + hmacBase64(secret, lines.join('\n'))
  const headers = { 'Client-Id': clientId, 'Request-Id': requestId, 'Request-Timestamp': timestamp, Signature: signature }
  if (method === 'POST') headers['Content-Type'] = 'application/json'
  return headers
}

function verify({ req, raw, path, secret, clientId }) {
  const h = k => req.headers[k.toLowerCase()] || ''
  if (!clientId || h('client-id') !== clientId) return false
  const rid = h('request-id')
  const ts = h('request-timestamp')
  const sig = h('signature')
  if (!rid || !ts || !sig) return false
  const parsed = Date.parse(ts)
  if (!Number.isFinite(parsed) || Math.abs(Date.now() - parsed) > 300_000) return false
  const lines = [`Client-Id:${h('client-id')}`, `Request-Id:${rid}`, `Request-Timestamp:${ts}`, `Request-Target:${path}`]
  if (req.method === 'POST') lines.push(`Digest:${sha256Base64(raw)}`)
  const expected = Buffer.from('HMACSHA256=' + hmacBase64(secret, lines.join('\n')))
  const got = Buffer.from(sig)
  return expected.length === got.length && timingSafeEqual(expected, got)
}

const readRaw = async req => { let s = ''; for await (const c of req) s += c; return s }

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(body === undefined ? '' : JSON.stringify(body))
}

export async function startMockDoku({
  port = Number(process.env.MOCK_DOKU_PORT || 3198),
  secret = process.env.DOKU_SECRET_KEY || 'qa-doku-secret',
  clientId = process.env.DOKU_CLIENT_ID || 'qa-doku-client',
  host = process.env.MERCH_CHECKOUT_HOST || 'checkout.qa.stadione.test',
} = {}) {
  const invoices = new Map() // invoice_number -> { invoice_number, amount, currency, status, session_id, created_at }
  const state = { mode: 'ok', statusMode: 'ok', defaultStatus: 'PENDING', requests: [] }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://127.0.0.1:${port}`)
      const path = url.pathname
      const raw = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readRaw(req) : ''

      // ---- test control surface (not part of DOKU) -------------------------
      if (path === '/health') return send(res, 200, { ok: true })
      if (path === '/__mock/state') return send(res, 200, { state, invoices: [...invoices.values()] })
      if (path === '/__mock/config' && req.method === 'POST') {
        const body = raw ? JSON.parse(raw) : {}
        if (body.mode) state.mode = body.mode
        if (body.statusMode) state.statusMode = body.statusMode
        if (body.defaultStatus) state.defaultStatus = body.defaultStatus
        return send(res, 200, { ok: true, state })
      }
      if (path === '/__mock/reset' && req.method === 'POST') {
        invoices.clear()
        state.mode = 'ok'; state.statusMode = 'ok'; state.defaultStatus = 'PENDING'; state.requests = []
        return send(res, 200, { ok: true })
      }
      if (path.startsWith('/__mock/status/') && req.method === 'POST') {
        const invoice = decodeURIComponent(path.slice('/__mock/status/'.length))
        const rec = invoices.get(invoice)
        if (!rec) return send(res, 404, { error: 'invoice not registered' })
        const body = raw ? JSON.parse(raw) : {}
        if (body.status) rec.status = body.status
        if (body.amount != null) rec.amount = Number(body.amount)
        return send(res, 200, { ok: true, invoice: rec })
      }
      if (path === '/__mock/invoice' && req.method === 'POST') {
        const body = raw ? JSON.parse(raw) : {}
        if (!body.invoice_number) return send(res, 400, { error: 'invoice_number required' })
        const rec = {
          invoice_number: body.invoice_number, amount: Number(body.amount || 0), currency: 'IDR',
          status: body.status || 'PENDING', session_id: 'mock-' + randomUUID().slice(0, 8), created_at: new Date().toISOString(),
        }
        invoices.set(rec.invoice_number, rec)
        return send(res, 201, { ok: true, invoice: rec })
      }
      if (path === '/__mock/requests') return send(res, 200, { requests: state.requests })

      // ---- DOKU SNAP API ---------------------------------------------------
      if (path === '/checkout/v1/payment' && req.method === 'POST') {
        state.requests.push({ method: 'POST', path, at: Date.now() })
        if (!verify({ req, raw, path, secret, clientId })) return send(res, 401, { error: 'invalid signature' })
        let body
        try { body = JSON.parse(raw) } catch { return send(res, 400, { error: 'invalid json' }) }
        if (state.mode === 'fail500') return send(res, 500, { error: 'mock internal error' })
        if (state.mode === 'timeout') { await new Promise(r => setTimeout(r, 4000)); return send(res, 504, { error: 'mock timeout' }) }
        const invoice = body?.order?.invoice_number
        const amount = Number(body?.order?.amount)
        if (!invoice || !Number.isFinite(amount)) return send(res, 400, { error: 'order.invoice_number and order.amount required' })
        const rec = {
          invoice_number: state.mode === 'wronginvoice' ? invoice + 'X' : invoice,
          amount, currency: body?.order?.currency || 'IDR',
          status: state.defaultStatus, session_id: 'mock-' + randomUUID().slice(0, 8),
          created_at: new Date().toISOString(), customer: body?.customer?.email || null,
        }
        invoices.set(invoice, rec)
        let payHost = host
        if (state.mode === 'wronghost') payHost = 'evil.example'
        const payUrl = state.mode === 'http' ? `http://${payHost}/merch/mock-pay/${invoice}` : `https://${payHost}/merch/mock-pay/${invoice}`
        return send(res, 200, {
          response: {
            order: { invoice_number: rec.invoice_number, session_id: rec.session_id, amount },
            payment: { url: payUrl, expired_date: new Date(Date.now() + 3600_000).toISOString() },
          },
        })
      }

      if (path.startsWith('/orders/v1/status/') && req.method === 'GET') {
        state.requests.push({ method: 'GET', path, at: Date.now() })
        if (!verify({ req, raw, path, secret, clientId })) return send(res, 401, { error: 'invalid signature' })
        if (state.statusMode === 'fail500') return send(res, 500, { error: 'mock status error' })
        const invoice = decodeURIComponent(path.slice('/orders/v1/status/'.length))
        const rec = invoices.get(invoice)
        if (!rec) return send(res, 404, { error: 'invoice not found' })
        const amount = state.statusMode === 'amountMismatch' ? rec.amount + 1000 : rec.amount
        const inv = state.statusMode === 'wrongInvoice' ? rec.invoice_number + 'X' : rec.invoice_number
        return send(res, 200, {
          order: { invoice_number: inv, amount, currency: rec.currency, status: rec.status === 'EXPIRED' ? 'ORDER_EXPIRED' : 'ORDER_GENERATED' },
          transaction: { status: rec.status, date: new Date().toISOString() },
          channel: { id: 'VIRTUAL_ACCOUNT_BCA' },
          acquirer: { id: 'BCA' },
          virtual_account_info: { virtual_account_number: '8808123456789' },
        })
      }

      return send(res, 404, { error: 'mock doku route not found: ' + path })
    } catch (e) {
      return send(res, 500, { error: String(e?.message || e) })
    }
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
  return {
    server, port, host, secret, clientId, state, invoices,
    setInvoiceStatus(invoice, status, extra = {}) {
      const rec = invoices.get(invoice)
      if (!rec) throw new Error('mock doku invoice not registered: ' + invoice)
      rec.status = status
      if (extra.amount != null) rec.amount = extra.amount
      return rec
    },
    close: () => new Promise(resolve => server.close(() => resolve())),
  }
}

/**
 * Build and POST a signed DOKU notification to the app callback. Used by tests
 * for both merch (SM-) and legacy invoices. Returns { status, body }.
 */
export async function sendDokuNotification({
  callbackUrl,
  invoice,
  amount,
  status = 'SUCCESS',
  secret = process.env.DOKU_SECRET_KEY || 'qa-doku-secret',
  clientId = process.env.DOKU_CLIENT_ID || 'qa-doku-client',
  target = '/api/payment/callback',
  currency = 'IDR',
  merchantId,
  channel = 'VIRTUAL_ACCOUNT_BCA',
  date = new Date().toISOString(),
  overrideHeaders = {},
}) {
  const payload = {
    order: {
      invoice_number: invoice, amount, currency,
      ...(merchantId ? { merchant_id: merchantId } : {}),
    },
    transaction: { status, date },
    channel: { id: channel },
    virtual_account_info: { virtual_account_number: '8808123456789' },
  }
  const raw = JSON.stringify(payload)
  const headers = { 'Content-Type': 'application/json', ...dokuHeaders({ method: 'POST', path: target, body: raw, secret, clientId }), ...overrideHeaders }
  const resp = await fetch(callbackUrl, { method: 'POST', headers, body: raw })
  const text = await resp.text()
  let body = null
  try { body = text ? JSON.parse(text) : null } catch { body = text }
  return { status: resp.status, body }
}

const isMain = process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]
if (isMain) {
  const mock = await startMockDoku()
  console.log(`[mock-doku] listening on http://127.0.0.1:${mock.port} (returning payment URLs on host ${mock.host})`)
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => mock.close().then(() => process.exit(0)))
}
