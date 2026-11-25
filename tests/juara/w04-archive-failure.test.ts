import test from "node:test"
import assert from "node:assert/strict"
import { loadArchive } from "../../src/lib/juara/archive-loader.ts"
import { createLatestGuard } from "../../src/lib/juara/latest-request.ts"

const CLUB = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const ID = "cccccccc-0000-4000-8000-000000000001"
const membership = { clubId: CLUB, role: "OWNER", clubName: "QA Club" }
const playbook = {
  id: ID, version_name: "CHAMPION 1Y", horizon_years: 1,
  target_sporting_outcome: "CHAMPION", tactical_dna_type: "HIGH_PRESSING",
  status: "DRAFT", created_at: "2026-11-25T00:00:00Z",
}
const json = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response

function fetcher(me: Response, pb?: Response): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input)
    if (url.includes("/clubs/me")) return me
    if (url.includes("/playbooks")) return pb ?? json({ playbooks: [] })
    throw new Error("unexpected path")
  }) as typeof fetch
}

test("exact audit case: clubs/me HTTP200 {} is unavailable, not false empty", async () => {
  const state = await loadArchive(fetcher(json({})))
  assert.equal(state.status, "unavailable")
  assert.equal(state.unavailable, true)
  assert.match(state.error ?? "", /tidak valid/)
  assert.equal(state.playbooks.length, 0)
})

test("exact audit case: playbooks HTTP200 [null] is unavailable, never rendered", async () => {
  const state = await loadArchive(fetcher(json({ ok: true, membership }), json({ playbooks: [null] })))
  assert.equal(state.status, "unavailable")
  assert.equal(state.membership?.clubId, CLUB)
  assert.equal(state.playbooks.length, 0)
})

test("exact audit case: 401 is unauthorized, distinct from empty", async () => {
  const state = await loadArchive(fetcher(json({ error: "auth" }, 401)))
  assert.equal(state.status, "unauthorized")
  assert.equal(state.unavailable, false)
  assert.match(state.error ?? "", /masuk/)
  assert.equal(state.membership, null)
  assert.equal(state.playbooks.length, 0)
})

test("exact audit case: explicit membership:null is no_club, not empty", async () => {
  const state = await loadArchive(fetcher(json({ ok: true, membership: null })))
  assert.equal(state.status, "no_club")
  assert.equal(state.error, null)
  assert.equal(state.unavailable, false)
})

test("valid empty list is the only state allowed to claim empty archive", async () => {
  const empty = await loadArchive(fetcher(json({ ok: true, membership }), json({ playbooks: [] })))
  assert.equal(empty.status, "empty")
  assert.equal(empty.error, null)
  assert.equal(empty.playbooks.length, 0)
  const ready = await loadArchive(fetcher(json({ ok: true, membership }), json({ playbooks: [playbook] })))
  assert.equal(ready.status, "ready")
  assert.equal(ready.playbooks[0]?.id, ID)
})

test("malformed rows and payloads fail closed", async () => {
  const noDate = await loadArchive(fetcher(json({ ok: true, membership }),
    json({ playbooks: [{ ...playbook, created_at: "not-a-date" }] })))
  assert.equal(noDate.status, "unavailable")
  const badId = await loadArchive(fetcher(json({ ok: true, membership }),
    json({ playbooks: [{ ...playbook, id: "x" }] })))
  assert.equal(badId.status, "unavailable")
  const badEnvelope = await loadArchive(fetcher(json({ ok: true, membership }), json({ nope: true })))
  assert.equal(badEnvelope.status, "unavailable")
  const http500 = await loadArchive(fetcher(json({ ok: true, membership }), json({ error: "boom" }, 500)))
  assert.equal(http500.status, "unavailable")
})

test("retry is a fresh load that can recover from unavailable", async () => {
  let attempt = 0
  const flaky = (async (input: string | URL | Request) => {
    const url = String(input)
    if (url.includes("/clubs/me")) return json({ ok: true, membership })
    attempt += 1
    return attempt === 1 ? json({ error: "boom" }, 500) : json({ playbooks: [playbook] })
  }) as typeof fetch
  const first = await loadArchive(flaky)
  assert.equal(first.status, "unavailable")
  const second = await loadArchive(flaky)
  assert.equal(second.status, "ready")
  assert.equal(second.playbooks.length, 1)
})

test("latest-request guard: older response cannot overwrite the current selection", () => {
  const guard = createLatestGuard()
  const first = guard.next()
  const second = guard.next()
  assert.equal(first.isCurrent(), false)
  assert.equal(second.isCurrent(), true)
})
