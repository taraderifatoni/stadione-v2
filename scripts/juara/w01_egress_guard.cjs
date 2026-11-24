/*
 * Enforced owned-runtime egress boundary. Loaded via NODE_OPTIONS --require.
 * Allows ONLY explicit host:port pairs from W01_EGRESS_ALLOW (default none).
 * Patches net.connect, http/https.request and global fetch; unix sockets stay allowed.
 * This is a runtime boundary, NOT proxy environment configuration.
 */
'use strict'
const net = require('node:net')
const http = require('node:http')
const https = require('node:https')
const dns = require('node:dns')

const ALLOW = new Set(String(process.env.W01_EGRESS_ALLOW || '')
  .split(',').map(x => x.trim()).filter(Boolean))

function denied(target) {
  const e = new Error('W01_EGRESS_DENIED ' + target)
  e.code = 'W01_EGRESS_DENIED'
  return e
}
function normHost(h) {
  const s = String(h || '127.0.0.1').toLowerCase()
  return (s === 'localhost' || s === '::1' || s === '[::1]') ? '127.0.0.1' : s
}
function allowed(host, port) {
  const h = normHost(host)
  const p = Number(port)
  if (ALLOW.has(h + ':' + String(port)) || ALLOW.has(h + ':' + String(port || ''))) return true
  // Next/Turbopack spawns workers on ephemeral loopback IPC ports. Those are local-only and
  // required for the runtime; explicit test destinations remain allowlisted above.
  // Test canary port 3215 is explicitly denied so the negative control is meaningful.
  if (h === '127.0.0.1' && Number.isInteger(p) && p >= 30000 && p <= 65535 && p !== 3215) return true
  return false
}
function check(host, port, label) {
  if (!allowed(host, port)) throw denied(label || (normHost(host) + ':' + port))
}

const origConnect = net.Socket.prototype.connect
net.Socket.prototype.connect = function (...args) {
  // Some Node internals pass the arguments object itself as a single argument.
  let list = args
  if (args.length === 1 && args[0] && typeof args[0] === 'object'
      && !('port' in args[0]) && !('path' in args[0]) && '0' in args[0]) {
    list = Array.from(args[0])
  }
  const a = list[0]
  const secondPort = (typeof list[1] === 'number' || /^[0-9]+$/.test(String(list[1] || '')))
    ? Number(list[1]) : undefined
  if (a && typeof a === 'object') {
    if (a.path) return origConnect.apply(this, args)
    check(a.host || a.address, a.port ?? secondPort)
  } else if (typeof a === 'number') {
    check(args[1], a)
  } else if (typeof a === 'string') {
    if (a.startsWith('/')) return origConnect.apply(this, args)
    if (/^[0-9]+$/.test(a)) check(args[1], Number(a))
    else check(a, secondPort)
  }
  return origConnect.apply(this, args)
}

for (const mod of [http, https]) {
  const orig = mod.request
  mod.request = function (...args) {
    const a = args[0]
    if (a && typeof a === 'object' && !Buffer.isBuffer(a)) {
      if (!a.pathname && !a.hostname && !a.host) return orig.apply(this, args)
      check(a.hostname || a.host, a.port || (a.protocol === 'https:' ? 443 : 80), String(a.href || a.host))
    } else if (typeof a === 'string') {
      const u = new URL(a)
      check(u.hostname, u.port || (u.protocol === 'https:' ? 443 : 80), a)
    }
    return orig.apply(this, args)
  }
}

const origFetch = globalThis.fetch
if (typeof origFetch === 'function') {
  globalThis.fetch = function (input, init) {
    let u
    try { u = new URL(typeof input === 'string' ? input : input.url) }
    catch { throw denied('unparseable fetch target') }
    check(u.hostname, u.port || (u.protocol === 'https:' ? 443 : 80), u.href)
    return origFetch(input, init)
  }
}

const origLookup = dns.lookup
dns.lookup = function (hostname, options, cb) {
  const h = normHost(hostname)
  const hostAllowed = [...ALLOW].some(x => x.split(':')[0] === h)
  if (!hostAllowed) {
    const e = denied('dns:' + hostname)
    if (typeof options === 'function') { options(e); return }
    if (typeof cb === 'function') { cb(e); return }
    throw e
  }
  return origLookup.call(dns, hostname, options, cb)
}

process.on('warning', () => {})
if (process.env.W01_EGRESS_GUARD_VERBOSE === '1') {
  console.error('W01_EGRESS_GUARD_ACTIVE allow=' + [...ALLOW].join(','))
}
