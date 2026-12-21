// Starts/stops the local QA stack: Supabase shim (PGlite) + mock DOKU + Next.
// Usage (CLI): node tools/merch-qa/stack.mjs [--dev|--start] [--keep]
// Tests can also import { startStack } from './stack.mjs'.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, qaEnv, APP_URL, SHIM_URL, DOKU_BASE, APP_PORT, SHIM_PORT, DOKU_PORT, PGLITE_MODULE } from './env.mjs'

async function waitFor(url, timeoutMs = 60_000, label = url) {
  const start = Date.now()
  let lastErr = ''
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url)
      if (r.status < 500) return true
      lastErr = 'HTTP ' + r.status
    } catch (e) { lastErr = e?.message || String(e) }
    await new Promise(r => setTimeout(r, 400))
  }
  throw new Error(`timeout waiting for ${label}: ${lastErr}`)
}

function launch(name, cmd, args, env, cwd = ROOT) {
  const child = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
  const log = []
  const capture = chunk => {
    const s = chunk.toString()
    log.push(s)
    if (log.length > 400) log.splice(0, log.length - 400)
    if (process.env.QA_STACK_LOG) process.stderr.write(`[${name}] ${s}`)
  }
  child.stdout.on('data', capture)
  child.stderr.on('data', capture)
  child.on('exit', (code, signal) => { if (process.env.QA_STACK_LOG) process.stderr.write(`[${name}] exited ${code}/${signal}\n`) })
  return { name, child, log, tail: (n = 40) => log.join('').split(/\r?\n/).slice(-n).join('\n') }
}

export async function startStack({ mode = 'dev', webpack = false, extraEnv = {} } = {}) {
  const env = qaEnv(extraEnv)
  const shim = launch('shim', process.execPath, ['tools/merch-qa/supabase-shim.mjs'], { ...env, SHIM_PORT: String(SHIM_PORT), PGLITE_MODULE })
  const doku = launch('doku', process.execPath, ['tools/merch-qa/mock-doku.mjs'], {
    ...env, MOCK_DOKU_PORT: String(DOKU_PORT), DOKU_SECRET_KEY: env.DOKU_SECRET_KEY, DOKU_CLIENT_ID: env.DOKU_CLIENT_ID,
    MERCH_CHECKOUT_HOST: env.MERCH_CHECKOUT_HOST,
  })
  const procs = { shim, doku }
  const stop = async () => {
    for (const p of Object.values(procs)) { try { p.child.kill('SIGTERM') } catch { /* ignore */ } }
    await new Promise(r => setTimeout(r, 600))
    for (const p of Object.values(procs)) { try { p.child.kill('SIGKILL') } catch { /* ignore */ } }
  }

  const withTimeout = async (p, url, ms, label) => {
    try { await waitFor(url, ms, label) } catch (e) {
      await stop()
      throw new Error(`${e.message}\n--- ${p.name} log ---\n${p.tail(40)}`)
    }
  }
  await withTimeout(shim, `${SHIM_URL}/health`, 45_000, 'supabase shim')
  await withTimeout(doku, `${DOKU_BASE}/health`, 10_000, 'mock doku')

  const next = launch('next', 'npx', ['next', mode === 'start' ? 'start' : 'dev', '-p', String(APP_PORT)], env)
  procs.next = next
  try {
    await waitFor(`${APP_URL}/api/merch/options`, 120_000, 'next app')
  } catch (e) {
    await stop()
    throw new Error(`${e.message}\n--- next log ---\n${next.tail(60)}`)
  }
  return { procs, stop, env, urls: { app: APP_URL, shim: SHIM_URL, doku: DOKU_BASE } }
}

const isMain = process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]
if (isMain) {
  const args = process.argv.slice(2)
  const mode = args.includes('--start') ? 'start' : 'dev'
  const stack = await startStack({ mode })
  console.log(`QA stack ready: app=${stack.urls.app} shim=${stack.urls.shim} doku=${stack.urls.doku} (Ctrl+C to stop)`)
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await stack.stop(); process.exit(0) })
  // keep alive
  await new Promise(() => {})
}
