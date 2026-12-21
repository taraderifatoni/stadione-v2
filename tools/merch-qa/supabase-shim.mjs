// Local Supabase-compatible QA server (Auth + minimal PostgREST) backed by PGlite.
// NOT production. Used only by tools/merch-qa E2E tests so the real Next app can run
// against real SQL with RLS without touching any hosted project.
//
// Run: PGLITE_MODULE=... node tools/merch-qa/supabase-shim.mjs
import http from 'node:http'
import { randomBytes, randomUUID } from 'node:crypto'
import { openDb } from './sql-runner.mjs'

const PORT = Number(process.env.SHIM_PORT || 3199)
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'qa-service-role-key'
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'qa-anon-key'

const { db } = await openDb()
await db.exec(`
  create table if not exists shim_passwords(user_id uuid primary key references auth.users(id) on delete cascade, pw text not null);
  create table if not exists shim_sessions(token text primary key, user_id uuid not null, refresh text not null unique, expires_at timestamptz not null default now() + interval '2 hours');
  create table if not exists shim_oauth_codes(code text primary key, user_id uuid not null, created_at timestamptz not null default now());
`)

const json = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers })
  res.end(body === undefined ? '' : JSON.stringify(body))
}

async function readBody(req) {
  let raw = ''
  for await (const c of req) raw += c
  return raw
}

function userJson(row) {
  if (!row) return null
  return {
    id: row.id, aud: 'authenticated', role: 'authenticated', email: row.email,
    email_confirmed_at: row.email_confirmed_at, phone: '', confirmed_at: row.email_confirmed_at,
    last_sign_in_at: new Date().toISOString(), app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: row.raw_user_meta_data || {}, identities: [], created_at: row.created_at,
    updated_at: row.created_at, is_anonymous: false,
  }
}

async function sessionFor(userId) {
  const access = 'sb-access-' + randomBytes(24).toString('hex')
  const refresh = 'sb-refresh-' + randomBytes(24).toString('hex')
  await db.query('insert into shim_sessions(token,user_id,refresh) values ($1,$2,$3)', [access, userId, refresh])
  const { rows } = await db.query('select * from auth.users where id=$1', [userId])
  return {
    access_token: access, token_type: 'bearer', expires_in: 7200,
    expires_at: Math.floor(Date.now() / 1000) + 7200, refresh_token: refresh, user: userJson(rows[0]),
  }
}

async function authUser(req) {
  const h = req.headers.authorization || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : ''
  if (!token) return null
  if (token === SERVICE_KEY) return { id: null, role: 'service_role' }
  const { rows } = await db.query(
    `select u.* from shim_sessions s join auth.users u on u.id=s.user_id where s.token=$1 and s.expires_at > now()`, [token])
  if (rows[0]) return { ...userJson(rows[0]), role: 'authenticated' }
  return null
}

// ---- PostgREST subset ------------------------------------------------------
const IDENT = /^[a-z_][a-z0-9_]*$/i
const q = s => '"' + String(s).replaceAll('"', '""') + '"'

function parseColumn(raw) {
  const m = /^([a-z_][a-z0-9_]*)(->>?)([a-z_][a-z0-9_]*)$/i.exec(raw)
  if (m) return `(${q(m[1])}${m[2]}'${m[3].replaceAll("'", "''")}')`
  const m2 = /^([a-z_][a-z0-9_]*)$/i.exec(raw)
  if (!m2) throw Object.assign(new Error('bad column ' + raw), { status: 400 })
  return q(m2[1])
}

function parseIn(list) {
  const inner = list.startsWith('(') && list.endsWith(')') ? list.slice(1, -1) : list
  if (inner === '') return []
  return inner.match(/"(?:[^"\\]|\\.)*"|[^,]+/g).map(v => {
    const t = v.trim()
    return t.startsWith('"') ? JSON.parse(t) : t
  })
}

// Column-type cache so bytea values can be inlined as SQL literals (PGlite cannot
// bind \\x hex string params to bytea columns). QA shim only.
const colTypes = new Map()
async function byteaColumns(table) {
  if (colTypes.has(table)) return colTypes.get(table)
  const { rows } = await db.query(
    `select column_name from information_schema.columns where table_schema='public' and table_name=$1 and data_type='bytea'`,
    [table])
  const set = new Set((rows || []).map(r => r.column_name))
  colTypes.set(table, set)
  return set
}

function sqlLiteral(v) {
  if (v === null) return 'NULL'
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (typeof v === 'number') return String(v)
  const s = String(v).replaceAll("'", "''")
  return "'" + s + "'"
}

function buildWhere(params, args) {
  const parts = []
  for (const [key, val] of params.entries()) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(key)) continue
    const col = parseColumn(key)
    const neg = val.startsWith('not.')
    const expr = neg ? val.slice(4) : val
    const dot = expr.indexOf('.')
    if (dot < 0) throw Object.assign(new Error('bad filter ' + val), { status: 400 })
    const op = expr.slice(0, dot)
    const raw = expr.slice(dot + 1)
    const lit = () => { args.push(raw === 'null' ? null : raw); return '$' + args.length }
    if (op === 'eq') { args.push(raw === 'null' ? null : raw); parts.push(`${neg ? 'not ' : ''}${col} is not distinct from $${args.length}`) }
    else if (op === 'neq') { args.push(raw); parts.push(`${col} is distinct from $${args.length}`) }
    else if (op === 'gt') { args.push(raw); parts.push(`${neg ? 'not ' : ''}${col} > $${args.length}`) }
    else if (op === 'gte') { args.push(raw); parts.push(`${neg ? 'not ' : ''}${col} >= $${args.length}`) }
    else if (op === 'lt') { args.push(raw); parts.push(`${col} < $${args.length}`) }
    else if (op === 'lte') { args.push(raw); parts.push(`${col} <= $${args.length}`) }
    else if (op === 'is') {
      if (raw === 'null') parts.push(`${neg ? 'not ' : ''}${col} is null`)
      else if (raw === 'true' || raw === 'false') parts.push(`${col} is ${neg ? 'not ' : ''}${raw}`)
      else throw Object.assign(new Error('bad is filter'), { status: 400 })
    } else if (op === 'in') {
      const vals = parseIn(raw)
      if (!vals.length) { parts.push(neg ? 'true' : 'false'); continue }
      const ph = vals.map(v => { args.push(v); return '$' + args.length })
      parts.push(`${neg ? 'not ' : ''}${col} in (${ph.join(',')})`)
    } else if (op === 'ilike') {
      args.push(raw.replaceAll('*', '%'))
      parts.push(`${neg ? 'not ' : ''}${col} ilike $${args.length}`)
    } else if (op === 'like') {
      args.push(raw.replaceAll('*', '%'))
      parts.push(`${neg ? 'not ' : ''}${col} like $${args.length}`)
    } else if (op === 'cs') {
      const vals = parseIn(raw)
      args.push(JSON.stringify(vals))
      parts.push(`${col} @> $${args.length}::jsonb`)
    } else throw Object.assign(new Error('unsupported operator ' + op), { status: 400 })
  }
  return parts.length ? ' where ' + parts.join(' and ') : ''
}

function buildOrder(params) {
  const raw = params.get('order')
  if (!raw) return ''
  const terms = raw.split(',').map(t => {
    const [col, ...mods] = t.split('.')
    if (!IDENT.test(col)) throw Object.assign(new Error('bad order'), { status: 400 })
    const dir = mods.includes('desc') ? 'desc' : 'asc'
    const nulls = mods.includes('nullsfirst') ? ' nulls first' : mods.includes('nullslast') ? ' nulls last' : ''
    return q(col) + ' ' + dir + nulls
  })
  return ' order by ' + terms.join(', ')
}

function serializeValue(v) {
  if (v instanceof Uint8Array) return '\\x' + Buffer.from(v).toString('hex')
  if (v instanceof Date) return v.toISOString()
  if (typeof v === 'bigint') return v.toString()
  return v
}
const serializeRow = row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, serializeValue(v)]))

function parseSelect(sel) {
  if (!sel || sel === '*') return '*'
  return sel.split(',').map(c => {
    c = c.trim()
    if (c === '*') return '*'
    const m = /^([a-z_][a-z0-9_]*)(?::[a-z]+)?$/i.exec(c)
    if (!m) throw Object.assign(new Error('unsupported select ' + c), { status: 400 })
    return q(m[1])
  }).join(', ')
}

async function runAs(role, sub, fn) {
  return await db.transaction(async tx => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [sub || ''])
    await tx.exec(`set local role ${role}`)
    return await fn(tx)
  })
}

async function handleRest(req, res, url, raw) {
  const route = url.pathname.split('/').filter(Boolean).slice(2) // after /rest/v1
  const auth = await authUser(req)
  const isService = auth?.role === 'service_role' || (req.headers.apikey === SERVICE_KEY && !req.headers.authorization)
  const role = isService ? 'service_role' : auth ? 'authenticated' : 'anon'
  const sub = auth?.role === 'authenticated' ? auth.id : null
  const prefer = String(req.headers.prefer || '')
  const acceptObj = String(req.headers.accept || '').includes('application/vnd.pgrst.object+json')
  const single = acceptObj
  const wantsRep = prefer.includes('return=representation') || req.method === 'GET'

  try {
    if (route[0] === 'rpc' && req.method === 'POST') {
      const fn = route[1]
      if (!IDENT.test(fn)) return json(res, 400, { message: 'bad rpc' })
      const body = raw ? JSON.parse(raw) : {}
      const keys = Object.keys(body)
      if (!keys.every(k => IDENT.test(k))) return json(res, 400, { message: 'bad args' })
      const args = Object.values(body)
      const call = `select * from public.${q(fn)}(${keys.map((k, i) => `${q(k)} => $${i + 1}`).join(', ')})`
      const out = await runAs(role, sub, tx => tx.query(call, args))
      const meta = await db.query(`select proretset, prorettype::regtype::text as t from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname=$1 limit 1`, [fn])
      const ret = meta.rows[0]
      if (ret && !ret.proretset) {
        const row = out.rows[0]
        const val = row ? Object.values(row)[0] : null
        if (val === undefined) return json(res, 200, null)
        if (ret.t === 'void') return json(res, 200, null)
        if (val && typeof val === 'object' && !(val instanceof Date) && !(val instanceof Uint8Array)) return json(res, 200, val)
        if (typeof val === 'number' || typeof val === 'boolean' || val === null) return json(res, 200, val)
        if (/^(uuid|text|character|name|bpchar|citext|json|jsonb)/.test(ret.t)) return json(res, 200, typeof val === 'object' ? val : String(val))
        return json(res, 200, serializeValue(val))
      }
      return json(res, 200, out.rows.map(serializeRow))
    }

    const table = route[0]
    if (!table || !IDENT.test(table)) return json(res, 404, { message: 'not found' })
    const params = url.searchParams
    const args = []

    if (req.method === 'GET') {
      const cols = parseSelect(params.get('select'))
      let sql = `select ${cols} from public.${q(table)}` + buildWhere(params, args) + buildOrder(params)
      if (params.get('limit')) { args.push(Number(params.get('limit'))); sql += ' limit $' + args.length }
      if (params.get('offset')) { args.push(Number(params.get('offset'))); sql += ' offset $' + args.length }
      const out = await runAs(role, sub, tx => tx.query(sql, args))
      return sendRows(res, out.rows, single, 200)
    }
    if (req.method === 'POST') {
      const body = raw ? JSON.parse(raw) : {}
      const rows = Array.isArray(body) ? body : [body]
      if (!rows.length) return json(res, 201, wantsRep ? [] : undefined)
      const allKeys = [...new Set(rows.flatMap(r => Object.keys(r)))]
      if (!allKeys.every(k => IDENT.test(k))) return json(res, 400, { message: 'bad column' })
      const conflict = params.get('on_conflict') ? params.get('on_conflict').split(',').map(q).join(', ') : null
      const upsert = prefer.includes('resolution=merge-duplicates') && conflict
      const bcols = await byteaColumns(table)
      const values = []
      const tuples = rows.map(r => '(' + allKeys.map(k => {
        const v = r[k]
        if (bcols.has(k)) {
          // Inline bytea as a SQL literal (PGlite cannot bind \\x hex string params to bytea).
          return v === null || v === undefined ? 'NULL' : sqlLiteral(typeof v === 'string' ? v : Buffer.from(v).toString('hex'))
        }
        values.push(v === undefined || v === null ? null
          : (Array.isArray(v) || v instanceof Date || v instanceof Uint8Array) ? v
          : typeof v === 'object' ? JSON.stringify(v) : v)
        return '$' + values.length
      }).join(',') + ')')
      let sql = `insert into public.${q(table)} (${allKeys.map(q).join(', ')}) values ${tuples.join(', ')}`
      if (upsert) {
        const upd = allKeys.filter(k => !conflict.split(', ').includes(q(k)))
        sql += upd.length
          ? ` on conflict (${conflict}) do update set ${upd.map(k => `${q(k)} = excluded.${q(k)}`).join(', ')}`
          : ` on conflict (${conflict}) do nothing`
      }
      sql += ' returning *'
      const out = await runAs(role, sub, tx => tx.query(sql, values))
      if (wantsRep) return sendRows(res, out.rows, single, 201)
      res.writeHead(201); return res.end()
    }
    if (req.method === 'PATCH') {
      const body = raw ? JSON.parse(raw) : {}
      const keys = Object.keys(body)
      if (!keys.length) return json(res, 400, { message: 'empty patch' })
      if (!keys.every(k => IDENT.test(k))) return json(res, 400, { message: 'bad column' })
      const bcols = await byteaColumns(table)
      const sets = keys.map(k => {
        const v = body[k]
        if (bcols.has(k)) return `${q(k)} = ${v === null || v === undefined ? 'NULL' : sqlLiteral(typeof v === 'string' ? v : Buffer.from(v).toString('hex'))}`
        args.push(v === null || typeof v !== 'object' ? v
          : (Array.isArray(v) || v instanceof Date || v instanceof Uint8Array) ? v : JSON.stringify(v))
        return `${q(k)} = $${args.length}`
      })
      let sql = `update public.${q(table)} set ${sets.join(', ')}` + buildWhere(params, args) + ' returning *'
      const out = await runAs(role, sub, tx => tx.query(sql, args))
      if (wantsRep) return sendRows(res, out.rows, single, 200)
      res.writeHead(204); return res.end()
    }
    if (req.method === 'DELETE') {
      let sql = `delete from public.${q(table)}` + buildWhere(params, args) + ' returning *'
      const out = await runAs(role, sub, tx => tx.query(sql, args))
      if (wantsRep) return sendRows(res, out.rows, single, 200)
      res.writeHead(204); return res.end()
    }
    return json(res, 405, { message: 'method not allowed' })
  } catch (e) {
    const status = e.status || (/permission denied|row-level security/i.test(e.message) ? 403 : /violates|duplicate key|check constraint|foreign key/i.test(e.message) ? 409 : /invalid input|bad /.test(e.message) ? 400 : 500)
    return json(res, status, { message: e.message, code: e.code || (status === 409 ? '23505' : undefined), details: e.detail || null, hint: null })
  }
}

function sendRows(res, rows, single, status) {
  const out = rows.map(serializeRow)
  if (single) {
    if (out.length !== 1) return json(res, 406, { code: 'PGRST116', message: `JSON object requested, multiple (or no) rows returned`, details: `Results contain ${out.length} rows` })
    return json(res, status, out[0])
  }
  return json(res, status, out)
}

// ---- Auth -------------------------------------------------------------------
async function ensureUser(email, password, meta = {}) {
  const { rows } = await db.query('select * from auth.users where email=$1', [email])
  let id = rows[0]?.id
  if (!id) {
    id = randomUUID()
    await db.query(`insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values ($1,$2,now(),$3)`, [id, email, JSON.stringify(meta)])
    await db.query('insert into shim_passwords(user_id,pw) values ($1,$2)', [id, password || 'qa-password'])
  }
  return id
}
const QA_USERS = {
  'buyer1@qa.merch.test': { full_name: 'Buyer Satu' },
  'buyer2@qa.merch.test': { full_name: 'Buyer Dua' },
  'vendor1@qa.merch.test': { full_name: 'Vendor Satu' },
  'vendor2@qa.merch.test': { full_name: 'Vendor Dua' },
  'admin@qa.merch.test': { full_name: 'Admin QA' },
  'creator@qa.merch.test': { full_name: 'Kreator QA' },
  'sponsor@qa.merch.test': { full_name: 'Sponsor QA' },
}
for (const [email, meta] of Object.entries(QA_USERS)) await ensureUser(email, 'qa-password', meta)

async function handleAuth(req, res, url, raw) {
  const p = url.pathname.replace(/^\/auth\/v1/, '')
  if (p === '/authorize' && req.method === 'GET') {
    // Simulated Google consent: always approves the fixed QA Google account and
    // redirects back with a PKCE auth code (never leaves localhost).
    const redirect = url.searchParams.get('redirect_to') || 'http://localhost:3000'
    if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+\//.test(redirect)) return json(res, 403, { message: 'redirect not allowed' })
    const uid = await ensureUser('google.qa@qa.merch.test', 'oauth-'+randomBytes(8).toString('hex'), { full_name: 'Google QA', iss: 'google' })
    const code = 'oauth-' + randomBytes(16).toString('hex')
    await db.query('insert into shim_oauth_codes(code,user_id) values ($1,$2)', [code, uid])
    res.writeHead(302, { Location: redirect + (redirect.includes('?') ? '&' : '?') + 'code=' + code })
    return res.end()
  }
  if (p === '/token' && req.method === 'POST') {
    const grant = url.searchParams.get('grant_type')
    const body = raw ? JSON.parse(raw) : {}
    if (grant === 'password') {
      const { rows } = await db.query('select u.*, p.pw from auth.users u join shim_passwords p on p.user_id=u.id where u.email=$1', [body.email])
      if (!rows[0] || rows[0].pw !== body.password) return json(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' })
      return json(res, 200, await sessionFor(rows[0].id))
    }
    if (grant === 'pkce') {
      const { rows } = await db.query('select user_id from shim_oauth_codes where code=$1', [body.auth_code])
      if (!rows[0]) return json(res, 400, { error: 'invalid_grant', error_description: 'invalid flow state, no valid flow state found', msg: 'invalid flow state' })
      await db.query('delete from shim_oauth_codes where code=$1', [body.auth_code])
      return json(res, 200, await sessionFor(rows[0].user_id))
    }
    if (grant === 'refresh_token') {
      const { rows } = await db.query('select user_id from shim_sessions where refresh=$1', [body.refresh_token])
      if (!rows[0]) return json(res, 400, { error: 'invalid_grant', msg: 'Invalid Refresh Token' })
      return json(res, 200, await sessionFor(rows[0].user_id))
    }
    return json(res, 400, { error: 'unsupported_grant_type' })
  }
  if (p === '/signup' && req.method === 'POST') {
    const body = raw ? JSON.parse(raw) : {}
    if (!body.email || !body.password) return json(res, 422, { msg: 'email and password required' })
    const uid = await ensureUser(body.email.toLowerCase(), body.password, body.data || {})
    return json(res, 200, await sessionFor(uid))
  }
  if (p === '/user' && req.method === 'GET') {
    const auth = await authUser(req)
    if (!auth || auth.role !== 'authenticated') return json(res, 401, { msg: 'invalid JWT' })
    return json(res, 200, auth)
  }
  if (p === '/user' && req.method === 'PUT') {
    const auth = await authUser(req)
    if (!auth || auth.role !== 'authenticated') return json(res, 401, { msg: 'invalid JWT' })
    const body = raw ? JSON.parse(raw) : {}
    await db.query('update auth.users set raw_user_meta_data = raw_user_meta_data || $1::jsonb where id=$2', [JSON.stringify(body.data || {}), auth.id])
    return json(res, 200, auth)
  }
  if (p === '/logout' && req.method === 'POST') {
    const h = req.headers.authorization || ''
    if (h.startsWith('Bearer ')) await db.query('delete from shim_sessions where token=$1', [h.slice(7)])
    res.writeHead(204); return res.end()
  }
  return json(res, 404, { msg: 'auth route not found: ' + p })
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1:' + PORT)
    if (url.pathname === '/health') return json(res, 200, { ok: true })
    const raw = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await readBody(req) : ''
    if (url.pathname.startsWith('/auth/v1')) return await handleAuth(req, res, url, raw)
    if (url.pathname.startsWith('/rest/v1')) return await handleRest(req, res, url, raw)
    if (url.pathname === '/rest/v1/' || url.pathname === '/rest/v1') return json(res, 200, {})
    // QA-only direct SQL endpoint for seeding fixtures and asserting DB state.
    // Never exposed by the app; guarded by a local token.
    if (url.pathname === '/__qa/sql' && req.method === 'POST') {
      const token = req.headers['x-qa-token'] || ''
      if (token !== (process.env.QA_SQL_TOKEN || 'qa-sql-token')) return json(res, 403, { message: 'forbidden' })
      const body = raw ? JSON.parse(raw) : {}
      const sql = String(body.sql || '')
      const params = Array.isArray(body.params) ? body.params : []
      if (body.role) {
        const out = await runAs(body.role, body.sub || null, tx => tx.query(sql, params))
        return json(res, 200, { rows: out.rows.map(serializeRow), affected: out.affectedRows ?? null })
      }
      const out = await db.query(sql, params)
      return json(res, 200, { rows: out.rows.map(serializeRow), affected: out.affectedRows ?? null })
    }
    return json(res, 404, { message: 'not found' })
  } catch (e) {
    return json(res, 500, { message: e.message })
  }
})
server.listen(PORT, '127.0.0.1', () => console.log(`[shim] supabase-compatible QA server on http://127.0.0.1:${PORT}`))
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { try { await db.close() } catch {} process.exit(0) })
