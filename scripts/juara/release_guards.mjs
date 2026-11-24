#!/usr/bin/env node
/**
 * W02 / P1 release-hygiene guards. Pure checks, no secrets printed, no writes
 * outside the explicitly passed temp paths. Importable and CLI-callable.
 */
import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"

/** Group/other permission bits must be clear for a secret/env file. */
export function isPrivateMode(mode) {
  return (mode & 0o077) === 0
}

/** Assert file exists and is private (0600/0400 accepted). */
export function assertPrivateFile(file) {
  const st = fs.statSync(file)
  return { ok: isPrivateMode(st.mode), mode: (st.mode & 0o777).toString(8).padStart(3, "0") }
}

/** Remove only the listed temp paths; never follow into a directory tree. */
export function scrubTemp(paths) {
  let removed = 0
  for (const p of paths) {
    try {
      const st = fs.lstatSync(p)
      if (st.isFile() || st.isSymbolicLink()) {
        fs.unlinkSync(p)
        removed += 1
      } else if (st.isDirectory()) {
        fs.rmdirSync(p) // only succeeds when empty — no recursive deletion
        removed += 1
      }
    } catch (e) {
      if (e.code !== "ENOENT") throw e
    }
  }
  return removed
}

/** Pin a source artifact identity from explicit file contents. */
export function pinArtifact(files) {
  const h = crypto.createHash("sha256")
  for (const f of [...files].sort()) {
    h.update(path.basename(f))
    h.update(fs.readFileSync(f))
  }
  return h.digest("hex")
}

/** Fail-propagation: non-zero child result must be surfaced, never swallowed. */
export function assertExit(results) {
  const bad = results.filter((r) => r.code !== 0)
  return bad.length === 0 ? { ok: true } : { ok: false, failed: bad }
}

// CLI: `release_guards.mjs private <file>` | `scrub <p1> <p2>...` | `pin <f1> <f2>...`
if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, ...rest] = process.argv.slice(2)
  try {
    if (cmd === "private") {
      const r = assertPrivateFile(rest[0])
      console.log(JSON.stringify(r))
      process.exit(r.ok ? 0 : 1)
    } else if (cmd === "scrub") {
      console.log(JSON.stringify({ removed: scrubTemp(rest) }))
    } else if (cmd === "pin") {
      console.log(JSON.stringify({ sha256: pinArtifact(rest) }))
    } else {
      console.error("usage: release_guards.mjs <private|scrub|pin> ...")
      process.exit(2)
    }
  } catch (e) {
    console.error(`guard error: ${e.message}`)
    process.exit(1)
  }
}
