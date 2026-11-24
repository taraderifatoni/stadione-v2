import test from "node:test"
import assert from "node:assert/strict"
import { cancelReservation, type RpcClient } from "../../src/lib/pos/reservations.ts"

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
