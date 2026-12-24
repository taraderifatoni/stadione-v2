import test from "node:test"
import assert from "node:assert/strict"
import { pickFreeSlotIds, type BusyBooking, type SlotRow } from "../../src/lib/booking/lanes.ts"

// Bentuk data produksi: satu baris court_slots per jam untuk satu lapangan (satu lajur).
const hourly: SlotRow[] = Array.from({ length: 17 }, (_, i) => ({ id: `s${6 + i}`, split_index: 0, start_time: `${String(6 + i).padStart(2, "0")}:00:00` }))
const NOW = Date.parse("2026-12-24T10:00:00Z")
const booking = (slot: string, start: string, end: string, status = "confirmed"): BusyBooking =>
  ({ court_slot_id: slot, start_time: start, end_time: end, status, created_at: "2026-12-24T09:00:00Z" })
const freeAt = (busy: BusyBooking[], h: number, hours: number) =>
  pickFreeSlotIds(hourly, busy, `${String(h).padStart(2, "0")}:00:00`, `${String(h + hours).padStart(2, "0")}:00:00`, NOW, 65).length > 0

test("booking 2 jam (19-21) menutup semua awal yang beririsan, walau baris jam lain", () => {
  const busy = [booking("s19", "19:00:00", "21:00:00")]
  assert.equal(freeAt(busy, 17, 2), true)  // 17-19
  assert.equal(freeAt(busy, 18, 2), false) // 18-20
  assert.equal(freeAt(busy, 19, 1), false)
  assert.equal(freeAt(busy, 20, 1), false) // jam kedua dari booking 2 jam
  assert.equal(freeAt(busy, 20, 2), false)
  assert.equal(freeAt(busy, 21, 2), true)
})

test("dua orang memilih jam yang sama: yang kedua tidak mendapat baris bebas", () => {
  const busy = [booking("s19", "19:00:00", "20:00:00", "pending")]
  assert.equal(freeAt(busy, 19, 1), false)
})

test("pending lewat masa tahan 65 menit dilepas, yang baru tetap menahan", () => {
  const old: BusyBooking = { ...booking("s19", "19:00:00", "20:00:00", "pending"), created_at: "2026-12-24T08:00:00Z" }
  assert.equal(freeAt([old], 19, 1), true)
  const fresh: BusyBooking = { ...booking("s19", "19:00:00", "20:00:00", "pending"), created_at: "2026-12-24T09:30:00Z" }
  assert.equal(freeAt([fresh], 19, 1), false)
})
