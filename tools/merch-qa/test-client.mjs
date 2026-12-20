// Helpers for QA API tests: obtain a real password session from the Supabase
// shim, turn it into the @supabase/ssr cookie the Next server reads, and call
// the app the same way the browser does. QA only.
import { APP_URL, SHIM_URL, DOKU_BASE, DOKU_CLIENT, DOKU_SECRET, ADMIN_EMAIL } from './env.mjs'
import { dokuHeaders, sendDokuNotification } from './mock-doku.mjs'

const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
export const PASS = 'qa-password'
export const USERS = {
  buyer1: 'buyer1@qa.merch.test', buyer2: 'buyer2@qa.merch.test',
  vendor1: 'vendor1@qa.merch.test', vendor2: 'vendor2@qa.merch.test',
  admin: ADMIN_EMAIL, creator: 'creator@qa.merch.test', sponsor: 'sponsor@qa.merch.test',
  google: 'google.qa@qa.merch.test',
}

export function cookieFor(session, { name = 'sb-127-auth-token' } = {}) {
  const raw = JSON.stringify(session)
  const val = 'base64-' + Buffer.from(raw, 'utf8').toString('base64url')
  // Chunk like @supabase/ssr does at ~3180 chars per cookie.
  const size = 3180
  if (val.length <= size) return `${name}=${val}`
  const parts = []
  for (let i = 0; i < val.length; i += size) parts.push(`${name}.${parts.length}=${val.slice(i, i + size)}`)
  return parts.join('; ')
}

export async function passwordSession(email, password = PASS) {
  const resp = await fetch(`${SHIM_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    body: JSON.stringify({ email, password }),
  })
  const data = await resp.json()
  if (!resp.ok) throw new Error(`password sign-in failed for ${email}: ${data.error_description || data.msg || resp.status}`)
  return data
}

export async function makeClient(keyOrEmail, password = PASS) {
  const email = USERS[keyOrEmail] || keyOrEmail
  const session = await passwordSession(email, password)
  const cookie = cookieFor(session)
  const userId = session.user.id
  async function api(method, path, body, opts = {}) {
    const headers = {
      Cookie: opts.cookie ?? cookie,
      Origin: APP_URL,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {}),
    }
    const resp = await fetch(APP_URL + path, {
      method, headers, redirect: 'manual',
      body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
    })
    const ct = resp.headers.get('content-type') || ''
    let data = null
    if (ct.includes('application/json')) data = await resp.json().catch(() => null)
    else data = await resp.text().catch(() => '')
    return { status: resp.status, ok: resp.ok, data, headers: resp.headers }
  }
  return {
    email, userId, session, cookie,
    get: (path, opts) => api('GET', path, undefined, opts),
    post: (path, body = {}, opts) => api('POST', path, body, opts),
    patch: (path, body = {}, opts) => api('PATCH', path, body, opts),
    del: (path, opts) => api('DELETE', path, undefined, opts),
    api,
  }
}

export async function anonApi(method, path, body, opts = {}) {
  const resp = await fetch(APP_URL + path, {
    method, redirect: 'manual',
    headers: {
      Origin: APP_URL,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {}),
    },
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
  })
  const ct = resp.headers.get('content-type') || ''
  const data = ct.includes('application/json') ? await resp.json().catch(() => null) : await resp.text().catch(() => '')
  return { status: resp.status, ok: resp.ok, data, headers: resp.headers }
}

/** Valid 1x1 PNG (real image bytes, decodable by browsers). */
export function png1x1() {
  return Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082',
    'hex',
  )
}

/** Minimal PNG-like bytes with chosen dimensions (for probeImage thresholds). */
export function pngSized(width, height) {
  const b = Buffer.from(png1x1())
  b.writeUInt32BE(width, 16)
  b.writeUInt32BE(height, 20)
  return b
}

export const dataUrl = (buf, mime = 'image/png') => `data:${mime};base64,${buf.toString('base64')}`

export async function uploadAsset(client, { bytes = png1x1(), kind = 'logo_original', filename = 'logo.png', licenseAttested = true, contrast = 4.5 } = {}) {
  return client.post('/api/merch/assets', {
    data: dataUrl(bytes), filename, kind, licenseAttested, ...(contrast != null ? { contrast } : {}),
  })
}

// ---- mock DOKU control -----------------------------------------------------
export const dokuControl = {
  async state() { return (await fetch(`${DOKU_BASE}/__mock/state`)).json() },
  async reset() { return (await fetch(`${DOKU_BASE}/__mock/reset`, { method: 'POST' })).json() },
  async config(body) {
    return (await fetch(`${DOKU_BASE}/__mock/config`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })).json()
  },
  async setStatus(invoice, status, extra = {}) {
    const r = await fetch(`${DOKU_BASE}/__mock/status/${encodeURIComponent(invoice)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, ...extra }),
    })
    return { status: r.status, data: await r.json().catch(() => null) }
  },
  async registerInvoice(invoice, amount, status = 'PENDING') {
    const r = await fetch(`${DOKU_BASE}/__mock/invoice`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ invoice_number: invoice, amount, status }),
    })
    return { status: r.status, data: await r.json().catch(() => null) }
  },
}

export async function notifyDoku({ invoice, amount, status = 'SUCCESS', target = '/api/payment/callback', currency = 'IDR', headers, merchantId, channel }) {
  return sendDokuNotification({
    callbackUrl: `${APP_URL}/api/payment/callback`,
    invoice, amount, status, target, currency, headers, merchantId, channel,
    secret: DOKU_SECRET, clientId: DOKU_CLIENT,
  })
}

export { dokuHeaders, SHIM_URL, APP_URL, DOKU_BASE, DOKU_CLIENT, DOKU_SECRET }
