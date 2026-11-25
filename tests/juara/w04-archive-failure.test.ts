import test from "node:test"
import assert from "node:assert/strict"
import { loadArchive } from "../../src/lib/juara/archive-loader.ts"
import { createLatestGuard } from "../../src/lib/juara/latest-request.ts"

const membership = { clubId: "c1", role: "OWNER", clubName: "QA Club" }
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

test("archive load: clubs/me HTTP500 is unavailable, not a false empty archive", async () => {
  const state = await loadArchive(fetcher(json({ error: "boom" }, 500)))
  assert.equal(state.unavailable, true)
  assert.match(state.error ?? "", /data klub/)
  assert.equal(state.playbooks.length, 0)
})

test("archive load: playbooks HTTP500 keeps membership but is unavailable with error", async () => {
  const state = await loadArchive(fetcher(json({ membership }), json({ error: "boom" }, 500)))
  assert.equal(state.membership?.clubId, "c1")
  assert.equal(state.unavailable, true)
  assert.match(state.error ?? "", /arsip/)
  assert.equal(state.playbooks.length, 0)
})

test("archive load: malformed playbooks payload is an error, not empty", async () => {
  const state = await loadArchive(fetcher(json({ membership }), json({ nope: true })))
  assert.equal(state.unavailable, true)
  assert.match(state.error ?? "", /tidak valid/)
  assert.equal(state.playbooks.length, 0)
})

test("archive load: true empty and no-club states have no error", async () => {
  const empty = await loadArchive(fetcher(json({ membership }), json({ playbooks: [] })))
  assert.equal(empty.error, null)
  assert.equal(empty.unavailable, false)
  assert.equal(empty.playbooks.length, 0)
  const noClub = await loadArchive(fetcher(json({ membership: null })))
  assert.equal(noClub.error, null)
  assert.equal(noClub.unavailable, false)
  assert.equal(noClub.membership, null)
})

test("archive load: 401 is an explicit sign-in error", async () => {
  const state = await loadArchive(fetcher(json({ error: "auth" }, 401)))
  assert.match(state.error ?? "", /masuk/)
  assert.equal(state.membership, null)
})

test("latest-request guard: older response cannot overwrite the current selection", async () => {
  const guard = createLatestGuard()
  const first = guard.next()
  const second = guard.next()
  assert.equal(first.isCurrent(), false)
  assert.equal(second.isCurrent(), true)
  // Simulate out-of-order completion: first finishes after second was issued.
  assert.equal(first.isCurrent(), false)
  assert.equal(second.isCurrent(), true)
})
