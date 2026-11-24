import test from "node:test"
import assert from "node:assert/strict"
import { verifyUnresolved, type RecoveryDeps, type Unresolved } from "../../src/lib/pos/recovery-controller.ts"

function harness(opts: {
  status?: number; body?: any; court?: string | null; fetchThrows?: boolean
} = {}) {
  const state = { loading: [] as boolean[], msg: [] as string[], kind: [] as string[],
    cleared: 0, fetches: 0, txLoads: 0, slotLoads: 0, bodies: [] as any[] }
  const deps: RecoveryDeps = {
    fetch: (async (_url: any, init: any) => {
      state.fetches++
      if (opts.fetchThrows) throw new Error("offline")
      state.bodies.push(JSON.parse(init.body))
      return { ok: (opts.status ?? 200) < 400, text: async () => JSON.stringify(opts.body ?? { ok: true, status: "pending" }) } as any
    }) as any,
    setLoading: (v) => { state.loading.push(v) },
    setMsg: (v) => { state.msg.push(v) },
    setMsgType: (v) => { state.kind.push(v) },
    clearUnresolved: () => { state.cleared++ },
    loadTransactions: async () => { state.txLoads++ },
    loadSlots: async () => { state.slotLoads++ },
    selectedCourtId: opts.court === undefined ? "c1" : opts.court,
    bookingDate: "2026-11-24",
  }
  return { deps, state }
}

test("REAL handler: bookingId-only with empty invoice performs verification (was fetches=0)", async () => {
  const { deps, state } = harness({ body: { ok: true, status: "paid", invoice: "INV-SERVER" } })
  const u: Unresolved = { bookingId: "b1", invoice: "", requestId: "" }
  await verifyUnresolved(deps, u)
  assert.equal(state.fetches, 1)
  assert.deepEqual(state.bodies[0], { invoice: "", bookingId: "b1", requestId: "" })
  assert.equal(state.cleared, 1)
  assert.match(state.msg.at(-1) || "", /terverifikasi lunas/)
  assert.equal(state.loading.at(-1), false)
})

test("REAL handler: no court selected + valid pending response does not throw and always clears loading", async () => {
  const { deps, state } = harness({ court: null, body: { ok: true, status: "pending" } })
  await verifyUnresolved(deps, { bookingId: "b1", invoice: "I", requestId: "R" })
  assert.equal(state.fetches, 1)
  assert.equal(state.slotLoads, 0)
  assert.equal(state.loading.at(-1), false)
  assert.equal(state.cleared, 0)
  assert.match(state.msg.at(-1) || "", /belum terkonfirmasi/)
})

test("REAL handler: terminal failed/refunded clears lock, unknown/error keep it", async () => {
  for (const [st, cleared] of [["failed", 1], ["refunded", 1], ["unknown", 0]] as const) {
    const { deps, state } = harness({ body: { ok: true, status: st } })
    await verifyUnresolved(deps, { bookingId: "b1", invoice: "I", requestId: "R" })
    assert.equal(state.cleared, cleared, st)
    assert.equal(state.loading.at(-1), false)
  }
  const { deps, state } = harness({ status: 503, body: { error: "down" } })
  await verifyUnresolved(deps, { bookingId: "b1", invoice: "I", requestId: "R" })
  assert.equal(state.cleared, 0)
  assert.equal(state.loading.at(-1), false)
})

test("REAL handler: missing identity and network failure never unlock", async () => {
  const a = harness()
  await verifyUnresolved(a.deps, { bookingId: "", invoice: "", requestId: "" })
  assert.equal(a.state.fetches, 0); assert.equal(a.state.cleared, 0)
  const b = harness({ fetchThrows: true })
  await verifyUnresolved(b.deps, { bookingId: "b1", invoice: "I", requestId: "R" })
  assert.equal(b.state.cleared, 0); assert.equal(b.state.loading.at(-1), false)
})
