import test from "node:test"
import assert from "node:assert/strict"
import { makePlaybookPOST } from "../../src/app/api/juara/v1/playbooks/route.ts"
import { can } from "../../src/lib/juara/capabilities.ts"
import { decryptField } from "../../src/lib/juara/field-crypto.ts"

const keyring = { keyId: "v1", key: Buffer.alloc(32, 1) } as any
const clubId = "c1"
const payload = (equity?: number) => ({
  leagueTier: "LIGA_2", horizonYears: 1, targetOutcome: "CHAMPION",
  tacticalDna: "HIGH_PRESSING", formationMode: "MANUAL", baseFormation: "4-3-3",
  philosophy: { star: 25, competitive: 45, academy: 30 },
  guardrails: { ...(equity === undefined ? {} : { equity }), scrMax: 64 },
})
const req = (body: unknown) => new Request("http://localhost/save", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
})
const allow = (role: string) => async () => ({ ok: true as const, userId: "u1", clubId, role })
const deny = (code = "FORBIDDEN") => async () =>
  ({ ok: false as const, status: 403 as const, error: "akses ditolak", code })

function writerCapture(fail = false) {
  const rows: any[] = []
  const writer = async (row: any) => { rows.push(row); return fail ? { error: { message: "db down" } } : undefined }
  return { rows, writer }
}

test("save: OWNER client equity is authoritative, writer called exactly once, response has no equity", async () => {
  assert.equal(can("playbook.create", "OWNER" as never), true)
  const c = writerCapture()
  const res = await makePlaybookPOST({ authorize: allow("OWNER"), writer: c.writer, keyring,
    newId: () => "owner-saved-1" })(req(payload(16_000_000_000)))
  assert.equal(res.status, 201)
  const body = await res.json()
  assert.equal(body.id, "owner-saved-1")
  assert.equal(body.saved_equity, undefined)
  assert.equal(JSON.stringify(body).toLowerCase().includes("equity"), false)
  assert.equal(c.rows.length, 1)
  const plain = decryptField(Buffer.from(c.rows[0].owner_equity_injection_enc.slice(2), "hex"),
    keyring.key, clubId, "juara_playbooks", "owner_equity_injection_enc", "owner-saved-1")
  assert.equal(plain, "16000000000")
})

test("save: SD ignores client 999 and sentinel 1, uses saved encrypted finance only", async () => {
  assert.equal(can("salary.read", "SPORTING_DIRECTOR" as never), false)
  assert.equal(can("playbook.create", "SPORTING_DIRECTOR" as never), true)
  for (const clientValue of [999, 1]) {
    const c = writerCapture()
    const res = await makePlaybookPOST({ authorize: allow("SPORTING_DIRECTOR"), writer: c.writer, keyring,
      resolveSavedEquity: async () => 18_000_000_000, newId: () => "sd-saved-1" })(req(payload(clientValue)))
    assert.equal(res.status, 201)
    const body = await res.json()
    assert.equal(body.saved_equity, undefined)
    assert.equal(c.rows.length, 1)
    const plain = decryptField(Buffer.from(c.rows[0].owner_equity_injection_enc.slice(2), "hex"),
      keyring.key, clubId, "juara_playbooks", "owner_equity_injection_enc", "sd-saved-1")
    assert.equal(plain, "18000000000")
  }
})

test("save: writer failure is NOT success; no alternate 201 branch", async () => {
  const c = writerCapture(true)
  const res = await makePlaybookPOST({ authorize: allow("OWNER"), writer: c.writer, keyring })(req(payload(1)))
  assert.notEqual(res.status, 201)
  assert.equal(res.status, 500)
  assert.equal((await res.json()).error, "Gagal menyimpan Playbook")
})

test("save: missing finance / no membership / foreign produce zero writes", async () => {
  const missing = writerCapture()
  const r1 = await makePlaybookPOST({ authorize: allow("SPORTING_DIRECTOR"), writer: missing.writer, keyring,
    resolveSavedEquity: async () => null })(req(payload()))
  assert.equal(r1.status, 422)
  assert.equal((await r1.json()).code, "EQUITY_UNAVAILABLE")
  assert.equal(missing.rows.length, 0)
  for (const code of ["NO_CLUB", "FORBIDDEN"]) {
    const c = writerCapture()
    const res = await makePlaybookPOST({ authorize: deny(code), writer: c.writer, keyring })(req(payload(1)))
    assert.equal(res.status, 403)
    assert.equal((await res.json()).code, code)
    assert.equal(c.rows.length, 0)
  }
})

test("save: malformed payload is rejected before any writer call", async () => {
  const c = writerCapture()
  const res = await makePlaybookPOST({ authorize: allow("OWNER"), writer: c.writer, keyring })(req({ guardrails: { equity: -1 } }))
  assert.equal(res.status, 400)
  assert.equal(c.rows.length, 0)
})
