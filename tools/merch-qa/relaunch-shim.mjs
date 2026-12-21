// Relaunches only the QA Supabase shim (fresh in-memory DB). Used while iterating.
// Usage: node tools/merch-qa/relaunch-shim.mjs
import { spawn } from 'node:child_process'
import { qaEnv, ROOT } from './env.mjs'
import { writeFileSync, openSync, closeSync } from 'node:fs'

const env = qaEnv()
const log = openSync('/tmp/opencode/merch-shim.log', 'w')
const p = spawn(process.execPath, ['tools/merch-qa/supabase-shim.mjs'], {
  cwd: ROOT, env, detached: true, stdio: ['ignore', log, log],
})
p.unref()
writeFileSync('/tmp/opencode/merch-shim.pid', String(p.pid))
closeSync(log)
console.log('shim pid', p.pid)
