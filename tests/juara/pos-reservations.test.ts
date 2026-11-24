import test from "node:test"
import assert from "node:assert/strict"
import { cancelReservation, type BookingTable } from "../../src/lib/pos/reservations.ts"

function table(result: any): BookingTable {
  return { delete: () => ({ eq: () => ({ select: async () => result }) }) } as any
}

test("compensation succeeds only when exactly one row is deleted", async () => {
  assert.deepEqual(await cancelReservation(table({ data: [{ id: "b1" }], error: null }), "b1"), { ok: true })
})

test("compensation denied (42501) is NOT reported as cancelled", async () => {
  const r = await cancelReservation(table({ data: null, error: { message: "permission denied for table bookings" } }), "b1")
  assert.equal(r.ok, false)
  assert.match(r.detail || "", /permission denied/)
})

test("compensation no-op (0 rows) is NOT reported as cancelled", async () => {
  const r = await cancelReservation(table({ data: [], error: null }), "b1")
  assert.equal(r.ok, false)
  assert.match(r.detail || "", /tidak ada booking/)
})

test("compensation multiple rows is NOT reported as cancelled", async () => {
  const r = await cancelReservation(table({ data: [{ id: "b1" }, { id: "b2" }], error: null }), "b1")
  assert.equal(r.ok, false)
})
