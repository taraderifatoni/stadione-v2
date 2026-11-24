import test from "node:test"
import assert from "node:assert/strict"
import { cancelReservation, confirmSplitReservation, type RpcClient } from "../../src/lib/pos/reservations.ts"

const client = (data: any, error: any = null): RpcClient => ({
  rpc: async (name, args) => {
    assert.equal(name, "w01_cancel_unpaid_reservation")
    assert.deepEqual(args, { p_booking_id: "b1" })
    return { data, error }
  },
})

test("compensation succeeds only when RPC reports cancelled", async () => {
  assert.deepEqual(await cancelReservation(client({ ok: true, reason: "cancelled" }), "b1"), { ok: true })
})

test("compensation denied by RPC is NOT reported as cancelled", async () => {
  for (const reason of ["not_authorized", "not_pending", "has_settled_tender", "write_failed"]) {
    const r = await cancelReservation(client({ ok: false, reason }), "b1")
    assert.equal(r.ok, false)
    assert.equal(r.detail, reason)
  }
})

test("compensation RPC error is truthful, never cancelled", async () => {
  const r = await cancelReservation(client(null, { message: "permission denied for function" }), "b1")
  assert.equal(r.ok, false)
  assert.match(r.detail || "", /permission denied/)
})


const confirmClient = (data: any, error: any = null): RpcClient => ({
  rpc: async (name, args) => {
    assert.equal(name, "w01_confirm_split_reservation")
    assert.deepEqual(args, { p_booking_id: "b1" })
    return { data, error }
  },
})

test("split confirmation succeeds only on exact authorized ok=true", async () => {
  assert.deepEqual(await confirmSplitReservation(confirmClient({ ok: true, reason: "confirmed" }), "b1"), { ok: true })
})

test("split confirmation zero-row / changed / denied / malformed never succeed", async () => {
  for (const body of [null, { ok: false, reason: "no_booking" },
    { ok: false, reason: "not_pending", current_status: "cancelled" },
    { ok: false, reason: "not_authorized" }, {}]) {
    const r = await confirmSplitReservation(confirmClient(body), "b1")
    assert.equal(r.ok, false, JSON.stringify(body))
  }
  const e = await confirmSplitReservation(confirmClient(null, { message: "transport error" }), "b1")
  assert.equal(e.ok, false)
  assert.match(e.detail || "", /transport/)
})
