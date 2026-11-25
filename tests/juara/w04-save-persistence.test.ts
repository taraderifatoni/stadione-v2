import test from "node:test"
import assert from "node:assert/strict"
import { makePlaybookPOST } from "../../src/app/api/juara/v1/playbooks/route.ts"
import { can } from "../../src/lib/juara/capabilities.ts"

const payload = (equity?: number) => ({
  leagueTier: "LIGA_2", horizonYears: 1, targetOutcome: "CHAMPION",
  tacticalDna: "HIGH_PRESSING", formationMode: "MANUAL", baseFormation: "4-3-3",
  philosophy: { star: 25, competitive: 45, academy: 30 },
  guardrails: { ...(equity === undefined ? {} : { equity }), scrMax: 64 },
})
const req = (body: unknown) => new Request("http://localhost/save", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
})
const allow = (role: string) => async () => ({ ok: true as const, userId: "u1", clubId: "c1", role })
const deny = (code = "FORBIDDEN") => async () =>
  ({ ok: false as const, status: 403 as const, error: "akses ditolak", code })

function capture() {
  const seen: any[] = []
  return {
    seen,
    buildRow: (input: any, clubId: string, rowId: string) => {
      seen.push({ input, clubId, rowId })
      return { id: rowId, club_id: clubId } as any
    },
  }
}

test("save: OWNER client equity is authoritative under playbook.create", async () => {
  assert.equal(can("playbook.create", "OWNER" as never), true)
  const c = capture()
  const res = await makePlaybookPOST({ authorize: allow("OWNER"), buildRow: c.buildRow,
    newId: () => "owner-saved-1" })(req(payload(16_000_000_000)))
  assert.equal(res.status, 201)
  const body = await res.json()
  assert.equal(body.id, "owner-saved-1")
  assert.equal(c.seen[0].input.guardrails.equity, 16_000_000_000)
})

test("save: SD uses saved encrypted finance only, never client equity or sentinel", async () => {
  assert.equal(can("salary.read", "SPORTING_DIRECTOR" as never), false)
  assert.equal(can("playbook.create", "SPORTING_DIRECTOR" as never), true)
  const c = capture()
  const res = await makePlaybookPOST({ authorize: allow("SPORTING_DIRECTOR"), buildRow: c.buildRow,
    resolveSavedEquity: async () => 18_000_000_000, newId: () => "sd-saved-1" })(req(payload(999)))
  assert.equal(res.status, 201)
  const body = await res.json()
  assert.equal(body.saved_equity, 18_000_000_000)
  assert.equal(c.seen[0].input.guardrails.equity, 18_000_000_000)
  assert.notEqual(c.seen[0].input.guardrails.equity, 999)
  assert.notEqual(c.seen[0].input.guardrails.equity, 1)
})

test("save: SD without saved finance fails closed with visible error code", async () => {
  const c = capture()
  const res = await makePlaybookPOST({ authorize: allow("SPORTING_DIRECTOR"), buildRow: c.buildRow,
    resolveSavedEquity: async () => null })(req(payload()))
  assert.equal(res.status, 422)
  assert.equal((await res.json()).code, "EQUITY_UNAVAILABLE")
  assert.equal(c.seen.length, 0)
})

test("save: no-membership and foreign denial return no persisted id", async () => {
  for (const code of ["NO_CLUB", "FORBIDDEN"]) {
    const c = capture()
    const res = await makePlaybookPOST({ authorize: deny(code), buildRow: c.buildRow })(req(payload(1)))
    assert.equal(res.status, 403)
    assert.equal((await res.json()).code, code)
    assert.equal(c.seen.length, 0)
  }
})

test("save: malformed payload is rejected before any row is built", async () => {
  const c = capture()
  const res = await makePlaybookPOST({ authorize: allow("OWNER"), buildRow: c.buildRow })(req({ guardrails: { equity: -1 } }))
  assert.equal(res.status, 400)
  assert.equal(c.seen.length, 0)
})
