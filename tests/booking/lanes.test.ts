import test from "node:test"
import assert from "node:assert/strict"
import { pickFreeSlotIds } from "../../src/lib/booking/lanes.ts"

const now = Date.parse("2026-12-24T10:00:00Z")
const hourRows = Array.from({ length: 17 }, (_, i) => ({ id: `s${i + 6}`, split_index: 0, start_time: `${String(i + 6).padStart(2, "0")}:00:00` }))
const bk = (slot: string, st: string, en: string, status = "confirmed", created = "2026-12-24T09:59:00Z") =>
  ({ court_slot_id: slot, start_time: st, end_time: en, status, created_at: created })

test("production layout (one row per hour): a booked hour blocks the whole court", () => {
  const busy = [bk("s6", "06:00:00", "07:00:00")]
  assert.deepEqual(pickFreeSlotIds(hourRows, busy, "06:00", "07:00", now, 30), [])
})
test("booking pointing at another row of the same court still blocks overlapping hours (multi-hour)", () => {
  const busy = [bk("s6", "06:00:00", "08:00:00")] // 2h booking stored on the 06:00 row
  assert.deepEqual(pickFreeSlotIds(hourRows, busy, "07:00", "08:00", now, 30), [])
  assert.deepEqual(pickFreeSlotIds(hourRows, busy, "08:00", "09:00", now, 30), ["s8"])
})
test("free hour picks the row starting at that hour", () => {
  assert.deepEqual(pickFreeSlotIds(hourRows, [], "13:00", "15:00", now, 30), ["s13"])
})
test("expired pending hold does not block; fresh pending does", () => {
  const stale = [bk("s9", "09:00:00", "10:00:00", "pending", "2026-12-24T09:00:00Z")]
  const fresh = [bk("s9", "09:00:00", "10:00:00", "pending", "2026-12-24T09:55:00Z")]
  assert.deepEqual(pickFreeSlotIds(hourRows, stale, "09:00", "10:00", now, 30), ["s9"])
  assert.deepEqual(pickFreeSlotIds(hourRows, fresh, "09:00", "10:00", now, 30), [])
})
test("repo layout (one untimed row per lane, splittable): lanes are independent", () => {
  const rows = [{ id: "a", split_index: 0, start_time: null }, { id: "b", split_index: 1, start_time: null }]
  const busy = [bk("a", "10:00:00", "11:00:00")]
  assert.deepEqual(pickFreeSlotIds(rows, busy, "10:00", "11:00", now, 30), ["b"])
  assert.deepEqual(pickFreeSlotIds(rows, busy, "11:00", "12:00", now, 30), ["a", "b"])
})
