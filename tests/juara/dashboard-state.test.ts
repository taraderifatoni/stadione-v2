import test from "node:test"
import assert from "node:assert/strict"
import { loadDashboard } from "../../src/lib/juara/dashboard-state.ts"

const ok = (body: any) => ({ ok: true, json: async () => body })
const fail = () => ({ ok: false, json: async () => ({}) })

test("dashboard: club fails, playbooks succeed -> no false empty club", async () => {
  const r = await loadDashboard(async (u) => u.includes("clubs") ? fail() : ok({ playbooks: [{ id: "p1" }] }))
  assert.equal(r.clubState, "unavailable")
  assert.equal(r.playbookState, "ready")
  assert.equal(r.membership, null)
  assert.equal(r.playbooks.length, 1)
  assert.deepEqual(r.errors, ["club"])
})

test("dashboard: playbooks fail, club succeeds -> no false 'no playbook'", async () => {
  const r = await loadDashboard(async (u) => u.includes("clubs") ? ok({ membership: { clubName: "QA Club", role: "OWNER" } }) : fail())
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
    return u.includes("clubs") ? ok({ membership: { clubName: "QA Club" } }) : ok({ playbooks: [] })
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
    return u.includes("clubs") ? ok({ membership: { clubName: "QA Club" } }) : ok({ playbooks: [] })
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
