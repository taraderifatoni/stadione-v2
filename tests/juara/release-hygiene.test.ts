import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import crypto from "node:crypto"
import { isPrivateMode, assertPrivateFile, scrubTemp, pinArtifact, assertExit } from "../../scripts/juara/release_guards.mjs"

function tmpFile(mode: number) {
  const p = path.join(os.tmpdir(), `w02-guard-${crypto.randomUUID()}.tmp`)
  fs.writeFileSync(p, "secret=value\n")
  fs.chmodSync(p, mode)
  return p
}

test("release hygiene: 0600 and 0400 accepted as private", () => {
  assert.equal(isPrivateMode(0o600), true)
  assert.equal(isPrivateMode(0o400), true)
  assert.equal(isPrivateMode(0o644), false)
  assert.equal(isPrivateMode(0o777), false)
})

test("release hygiene: world-readable env file rejected without printing secret", () => {
  const p = tmpFile(0o644)
  const r = assertPrivateFile(p)
  assert.equal(r.ok, false)
  assert.equal(r.mode, "644")
  fs.unlinkSync(p)
})

test("release hygiene: scrub removes only listed temp files", () => {
  const a = tmpFile(0o600)
  const b = tmpFile(0o600)
  assert.equal(scrubTemp([a, b, a]), 2)
  assert.equal(fs.existsSync(a), false)
  assert.equal(fs.existsSync(b), false)
})

test("release hygiene: artifact pin is deterministic and content-bound", () => {
  const p = tmpFile(0o600)
  fs.writeFileSync(p, "v1")
  const h1 = pinArtifact([p])
  const h2 = pinArtifact([p])
  fs.writeFileSync(p, "v2")
  assert.equal(h1, h2)
  assert.notEqual(h1, pinArtifact([p]))
  fs.unlinkSync(p)
})

test("release hygiene: failing child result propagates (no swallowed error)", () => {
  assert.deepEqual(assertExit([{ code: 0 }]), { ok: true })
  const r = assertExit([{ code: 0 }, { code: 2 }])
  assert.equal(r.ok, false)
  assert.deepEqual((r as any).failed, [{ code: 2 }])
})
