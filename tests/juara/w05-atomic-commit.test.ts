import test from "node:test"
import assert from "node:assert/strict"
import { makeCommitPOST } from "../../src/app/api/juara/v1/clubs/player-import/commit/route.ts"
import { canonicalImportPayload, payloadSha256 } from "../../src/lib/juara/w05/import-payload.ts"

const SEASON = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
const UUID_A = "aaaaaaaa-0000-4000-8000-000000000001"
const UUID_B = "bbbbbbbb-0000-4000-8000-000000000002"
const row = (name: string) => ({
  valid: true, full_name: name, date_of_birth: "2000-01-01", birth_quarter: "Q1",
  phv_maturity_stage: "ADULT", is_foreign_quota: false, is_homegrown_epa: false,
  source_player_id: name, source_label: "TEMPLATE_PRD", source_row: 2,
})
const body = (rows: unknown[] = [row("Alice"), row("Bob")]) =>
  JSON.stringify({ idempotencyKey: "imp-2026-01", seasonId: SEASON, rows })
const auth = async () => ({ ok: true as const, userId: "u1", clubId: "c1", role: "OWNER" })
const deny = async () => ({ ok: false as const, status: 403 as const, error: "akses ditolak", code: "FORBIDDEN" })
const post = (b: string, a: () => Promise<any>, writer?: any) =>
  makeCommitPOST({ authorize: a, ...(writer ? { writer } : {}) })(
    new Request("http://x", { method: "POST", body: b }))

test("commit: successful atomic RPC reports saved IDs and separates attempted vs committed writes", async () => {
  let calls = 0
  const res = await post(body(), auth, async () => {
    calls++
    return { data: { committed: true, replay: false, idempotency_key: 'imp-2026-01', season_id: SEASON, saved_ids: [UUID_A, UUID_B], count: 2 } }
  })
  assert.equal(res.status, 200)
  const out = await res.json()
  assert.equal(out.label, "COMMIT_EXECUTED")
  assert.equal(out.count, 2)
  assert.deepEqual(out.savedIds, [UUID_A, UUID_B])
  assert.equal(out.attemptedRpc, 1)
  assert.equal(out.committedWrites, 2)
  assert.equal(calls, 1)
})

test("commit: durable replay returns prior IDs with zero new committed writes", async () => {
  const res = await post(body(), auth, async () => ({
    data: { committed: false, replay: true, idempotency_key: 'imp-2026-01', season_id: SEASON, saved_ids: [UUID_A, UUID_B], count: 2 },
  }))
  const out = await res.json()
  assert.equal(out.replay, true)
  assert.equal(out.label, "REPLAY_EXECUTED")
  assert.equal(out.attemptedRpc, 1)
  assert.equal(out.committedWrites, 0)
  assert.deepEqual(out.savedIds, [UUID_A, UUID_B])
})

test("commit: RPC error and thrown error never claim committed writes", async () => {
  const err = await post(body(), auth, async () => ({ error: { code: "DB_FAULT", message: "boom" } }))
  assert.equal(err.status, 502)
  const e = await err.json()
  assert.equal(e.code, "COMMIT_UNKNOWN")
  assert.equal(e.committedWrites, null)
  assert.equal(e.attemptedRpc, 1)
  assert.equal(e.retryKey, "imp-2026-01")
  const thrown = await post(body(), auth, async () => { throw new Error("boom") })
  assert.equal(thrown.status, 502)
  const t = await thrown.json()
  assert.equal(t.outcome, "UNKNOWN")
  assert.equal(t.committedWrites, null)
})

test("commit: all-or-nothing blocks any rejected/quarantined row before RPC", async () => {
  let called = 0
  const rows = [row("Alice"), { ...row("Bob"), valid: false }]
  const res = await post(body(rows), auth, async () => { called++; return { data: {} } })
  assert.equal(res.status, 400)
  assert.equal((await res.json()).code, "ALL_OR_NOTHING")
  assert.equal(called, 0)
})

test("commit: unauthorized, malformed envelope and empty rows never call writer", async () => {
  let called = 0
  const writer = async () => { called++; return { data: {} } }
  assert.equal((await post(body(), deny, writer)).status, 403)
  assert.equal((await post("null", auth, writer)).status, 400)
  assert.equal((await post(JSON.stringify({ idempotencyKey: "k", seasonId: "bad", rows: [] }), auth, writer)).status, 400)
  assert.equal((await post(JSON.stringify({ idempotencyKey: "imp-key", seasonId: SEASON, rows: [] }), auth, writer)).status, 400)
  assert.equal(called, 0)
})

test("payload: canonical hash is stable, order-independent and payload-bound", () => {
  const a = { idempotencyKey: "k1", seasonId: SEASON, rows: [row("Alice"), row("Bob")] }
  const b = { ...a, rows: [row("Bob"), row("Alice")] }
  assert.equal(payloadSha256(a), payloadSha256(b))
  assert.notEqual(payloadSha256(a), payloadSha256({ ...a, rows: [row("Alice")] }))
  assert.deepEqual(canonicalImportPayload(a).seasonId, SEASON)
  // Same idempotency key with a different payload yields a different hash; the ledger detects the conflict.
  assert.notEqual(payloadSha256(a), payloadSha256({ ...a, idempotencyKey: "k1", rows: [row("Carol")] }))
})

const UUID_OK = "aaaaaaaa-0000-4000-8000-000000000001"
const ackBody = JSON.stringify({ idempotencyKey: "imp-ack-001", seasonId: SEASON,
  rows: [row("Ack")] })

test("strict ack: malformed/ambiguous RPC results are UNKNOWN, never COMMIT_EXECUTED", async () => {
  const badResults: any[] = [undefined, null, {}, { committed: false, replay: false },
    { committed: true, replay: false, saved_ids: ["bad"], count: 1 },
    { committed: true, replay: false, idempotency_key: 'imp-ack-001', season_id: SEASON, saved_ids: [UUID_OK], count: 2 },
    { committed: true, replay: false, idempotency_key: 'imp-ack-001', season_id: SEASON, saved_ids: [UUID_OK, UUID_OK], count: 2 },
    { committed: true, replay: true, idempotency_key: 'imp-ack-001', season_id: SEASON, saved_ids: [UUID_OK], count: 1 }]
  for (const r of badResults) {
    const res = await post(ackBody, auth, async () => (r === undefined ? undefined : { data: r }))
    assert.equal(res.status, 502)
    const out = await res.json()
    assert.equal(out.code, "COMMIT_UNKNOWN")
    assert.equal(out.committedWrites, null)
    assert.equal(out.retryKey, "imp-ack-001")
  }
})

test("strict ack: exact valid ack succeeds and cardinality must match", async () => {
  const good = await post(ackBody, auth, async () => ({
    data: { committed: true, replay: false, idempotency_key: 'imp-ack-001', season_id: SEASON, saved_ids: [UUID_OK], count: 1 },
  }))
  assert.equal(good.status, 200)
  const out = await good.json()
  assert.equal(out.label, "COMMIT_EXECUTED")
  assert.equal(out.committedWrites, 1)
  assert.deepEqual(out.savedIds, [UUID_OK])
})

test("strict ack: RPC ack for a different key/season is UNKNOWN", async () => {
  const res = await post(ackBody, auth, async () => ({ data: {
    committed: true, replay: false, idempotency_key: "other-key", season_id: SEASON,
    saved_ids: [UUID_OK], count: 1,
  } }))
  assert.equal(res.status, 502)
  assert.equal((await res.json()).code, "COMMIT_UNKNOWN")
})

test("transport loss after commit is UNKNOWN; retry with same key can replay same IDs", async () => {
  let calls = 0
  const lost = await post(ackBody, auth, async () => { calls++; throw new Error("connection reset after commit") })
  assert.equal(lost.status, 502)
  const unknown = await lost.json()
  assert.equal(unknown.outcome, "UNKNOWN")
  assert.equal(unknown.retryKey, "imp-ack-001")
  const retry = await post(ackBody, auth, async () => { calls++; return { data: {
    committed: false, replay: true, idempotency_key: "imp-ack-001", season_id: SEASON,
    saved_ids: [UUID_OK], count: 1,
  } } })
  assert.equal(retry.status, 200)
  const out = await retry.json()
  assert.equal(out.label, "REPLAY_EXECUTED")
  assert.deepEqual(out.savedIds, [UUID_OK])
  assert.equal(calls, 2)
})

test("commit route: oversized streamed body is cancelled early with no writer call", async () => {
  let reads = 0, cancelled = false, called = 0
  const stream = new ReadableStream<Uint8Array>({
    pull(c) { reads++; if (reads > 8) { c.close(); return } c.enqueue(new Uint8Array(262144)) },
    cancel() { cancelled = true },
  })
  const req = new Request("http://x", { method: "POST", body: stream, duplex: "half",
    headers: { "Content-Type": "application/json" } } as RequestInit & { duplex: "half" })
  const res = await makeCommitPOST({ authorize: auth,
    writer: async () => { called++; return { data: {} } } })(req)
  assert.equal(res.status, 400)
  assert.equal((await res.json()).code, "REQUEST_TOO_LARGE")
  assert.equal(called, 0)
  assert.ok(reads < 9)
  assert.equal(cancelled, true)
})

test("full ACK truth table with complete valid envelope", async () => {
  const envelope = (committed: boolean, replay: boolean) => ({
    committed, replay, idempotency_key: "imp-truth-001", season_id: SEASON,
    saved_ids: [UUID_OK], count: 1,
  })
  const good = await post(ackBody.replace("imp-ack-001", "imp-truth-001"), auth,
    async () => ({ data: envelope(true, false) }))
  assert.equal(good.status, 200)
  assert.equal((await good.json()).label, "COMMIT_EXECUTED")
  const replay = await post(ackBody.replace("imp-ack-001", "imp-truth-001"), auth,
    async () => ({ data: envelope(false, true) }))
  assert.equal(replay.status, 200)
  assert.equal((await replay.json()).label, "REPLAY_EXECUTED")
  for (const [c, r] of [[true, true], [false, false]] as const) {
    const bad = await post(ackBody.replace("imp-ack-001", "imp-truth-001"), auth,
      async () => ({ data: envelope(c, r) }))
    assert.equal(bad.status, 502, `combination ${c}/${r} must be UNKNOWN`)
    assert.equal((await bad.json()).code, "COMMIT_UNKNOWN")
  }
})
