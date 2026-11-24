import test from "node:test"
import assert from "node:assert/strict"
import { loadDashboard } from "../../src/lib/juara/dashboard-state.ts"

const membership = { clubId: "qa", clubName: "QA Club", role: "OWNER", leagueTier: "LIGA_2" }
const playbook = { id: "p1", version_name: "QA", target_sporting_outcome: "Stabilitas", status: "DRAFT", created_at: "2026-11-12T00:00:00Z" }
const ok = (body: any) => ({ ok: true, json: async () => body })
const fail = () => ({ ok: false, json: async () => ({}) })

test("dashboard: club fails, playbooks succeed -> no false empty club", async () => {
  const r = await loadDashboard(async (u) => u.includes("clubs") ? fail() : ok({ playbooks: [playbook] }))
  assert.equal(r.clubState, "unavailable")
  assert.equal(r.playbookState, "ready")
  assert.equal(r.membership, null)
  assert.equal(r.playbooks.length, 1)
  assert.deepEqual(r.errors, ["club"])
})

test("dashboard: playbooks fail, club succeeds -> no false 'no playbook'", async () => {
  const r = await loadDashboard(async (u) => u.includes("clubs") ? ok({ membership }) : fail())
  assert.equal(r.clubState, "ready")
  assert.equal(r.playbookState, "unavailable")
  assert.equal(r.membership.clubName, "QA Club")
  assert.deepEqual(r.errors, ["playbook"])
})

test("dashboard: both fail -> two independent unavailable states", async () => {
  const r = await loadDashboard(async () => fail())
  assert.equal(r.clubState, "unavailable")
  assert.equal(r.playbookState, "unavailable")
  assert.deepEqual(r.errors, ["club", "playbook"])
})

test("dashboard: delayed responses resolve to ready", async () => {
  const r = await loadDashboard(async (u) => {
    await new Promise((res) => setTimeout(res, 1))
    return u.includes("clubs") ? ok({ membership }) : ok({ playbooks: [] })
  })
  assert.equal(r.clubState, "ready")
  assert.equal(r.playbookState, "ready")
  assert.equal(r.playbooks.length, 0)
})

test("dashboard: ready empty is distinct from unavailable", async () => {
  const empty = await loadDashboard(async () => ok({ membership: null, playbooks: [] }))
  assert.equal(empty.clubState, "ready")
  assert.equal(empty.playbookState, "ready")
  assert.deepEqual(empty.errors, [])
})

test("dashboard: retry recovers after a prior failure (no cached error)", async () => {
  let attempt = 0
  const fetcher = async (u: string) => {
    attempt++
    if (attempt <= 2) return fail()
    return u.includes("clubs") ? ok({ membership }) : ok({ playbooks: [] })
  }
  const first = await loadDashboard(fetcher)
  assert.equal(first.clubState, "unavailable")
  const second = await loadDashboard(fetcher)
  assert.equal(second.clubState, "ready")
  assert.deepEqual(second.errors, [])
})

test("dashboard: malformed 200 payloads are unavailable, not confirmed empty", async () => {
  const r = await loadDashboard(async (u) => u.includes("clubs")
    ? ok({}) : ok({ playbooks: "not-an-array" }))
  assert.equal(r.clubState, "unavailable")
  assert.equal(r.playbookState, "unavailable")
  assert.deepEqual(r.errors, ["club", "playbook"])
})

for (const bad of ["invalid", {}, { ...membership, clubName: null }]) {
  test(`malformed membership is unavailable: ${JSON.stringify(bad)}`, async () => {
    const r = await loadDashboard(async u => ok(u.includes("clubs") ? { membership: bad } : { playbooks: [playbook] }))
    assert.equal(r.clubState, "unavailable")
    assert.equal(r.playbookState, "ready")
  })
}
for (const bad of [null, { ...playbook, id: null }, { ...playbook, created_at: "invalid" }]) {
  test(`malformed table row is unavailable: ${JSON.stringify(bad)}`, async () => {
    const r = await loadDashboard(async u => ok(u.includes("clubs") ? { membership } : { playbooks: [bad] }))
    assert.equal(r.clubState, "ready")
    assert.equal(r.playbookState, "unavailable")
    assert.deepEqual(r.playbooks, [])
  })
}
