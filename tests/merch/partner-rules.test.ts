import test from "node:test"
import assert from "node:assert/strict"
import {
  readyOn, addWorkDays, workDaysBetween, lateDeduction, progressOf, canCancel, rushFee, rushAllowed, qtyError, canNegotiate, validateOffer, partnerAnswerError, autoAccepts,
} from "../../src/lib/merch/partner-rules.ts"

const wib = (s: string) => new Date(`${s}+07:00`)
const H = new Set(["2027-03-08", "2027-03-09", "2027-03-10", "2027-03-11", "2027-03-12", "2027-03-15"])

test("Senin diterima sebelum 16.00: 10 hari yang dihitung, Minggu dilewati, Sabtu dihitung", () => {
  assert.equal(readyOn(wib("2027-01-11T10:00:00"), 10), "2027-01-22")
  assert.equal(readyOn(wib("2027-01-11T15:59:00"), 10), "2027-01-22")
})
test("jam 16.00 atau lebih mulai besok", () => {
  assert.equal(readyOn(wib("2027-01-11T16:00:00"), 10), "2027-01-23")
})
test("diterima hari Minggu: hitungan mulai Senin", () => {
  assert.equal(readyOn(wib("2027-01-10T09:00:00"), 10), "2027-01-22")
})
test("tanggal merah dan cuti bersama tidak dihitung", () => {
  assert.equal(readyOn(wib("2027-03-01T10:00:00"), 10, H), "2027-03-19")
  assert.equal(readyOn(wib("2027-03-01T10:00:00"), 10), "2027-03-12")
})
test("zona waktu: 23.30 UTC sudah hari berikutnya di WIB", () => {
  assert.equal(readyOn(new Date("2027-01-10T23:30:00Z"), 10), "2027-01-22")
})
test("jeda: hari kerja di antara dua tanggal", () => {
  assert.equal(workDaysBetween("2027-01-11", "2027-01-18", new Set()), 6)
  assert.equal(addWorkDays("2027-01-22", 3, new Set()), "2027-01-26")
})
test("potongan telat: 5 persen per hari kerja, maksimal 25 persen", () => {
  assert.equal(lateDeduction(1_000_000, 2), 100_000)
  assert.equal(lateDeduction(1_000_000, 9), 250_000)
  assert.equal(lateDeduction(1_000_000, 0), 0)
})
test("progres dan pembatalan", () => {
  assert.equal(progressOf(null, false).pct, 0)
  assert.equal(progressOf({ decision: "pending" }, true).pct, 10)
  assert.equal(progressOf({ decision: "accepted", production_state: "accepted" }, true).pct, 20)
  assert.equal(progressOf({ decision: "accepted", production_state: "accepted", proof_approved_at: "x" }, true).pct, 35)
  assert.equal(progressOf({ decision: "accepted", production_state: "delivered" }, true).pct, 100)
  assert.equal(canCancel({ production_state: "accepted" }), true)
  assert.equal(canCancel({ production_state: "in_production" }), false)
})
test("kilat: 25 persen, 20 mitra dan 5 Stadione, jumlahnya pas", () => {
  assert.deepEqual(rushFee(1_000_000), { total: 250_000, partner: 200_000, platform: 50_000 })
  const f = rushFee(1_234_567)
  assert.equal(f.partner + f.platform, f.total)
})
test("kilat hanya bila mitra mengaktifkan dan hari di antara batas tercepat dan standar", () => {
  assert.equal(rushAllowed(7, null), false)
  assert.equal(rushAllowed(4, 5), false)
  assert.equal(rushAllowed(5, 5), true)
  assert.equal(rushAllowed(9, 5), true)
  assert.equal(rushAllowed(10, 5), false)
})
test("minimal 5 pcs, nego mulai 13 pcs", () => {
  assert.ok(qtyError(1)); assert.ok(qtyError(4)); assert.equal(qtyError(5), null)
  assert.equal(canNegotiate(12), false); assert.equal(canNegotiate(13), true)
})
test("tawaran harus di bawah harga daftar dan tidak kurang dari separuhnya", () => {
  assert.equal(validateOffer(100_000, 90_000), null)
  assert.ok(validateOffer(100_000, 100_000)); assert.ok(validateOffer(100_000, 49_000)); assert.ok(validateOffer(100_000, 0))
})
test("jawaban mitra: balasan tidak di bawah harga terendah, putaran dua hanya terima atau tolak", () => {
  const n = { status: "offered" as const, round: 1, list_unit_idr: 100_000, offer_unit_idr: 80_000 }
  assert.equal(partnerAnswerError(n, "counter", 90_000, 85_000), null)
  assert.ok(partnerAnswerError(n, "counter", 82_000, 85_000))
  assert.ok(partnerAnswerError(n, "counter", 80_000, null))
  assert.ok(partnerAnswerError(n, "counter", 100_000, null))
  assert.ok(partnerAnswerError({ ...n, round: 2 }, "counter", 90_000, null))
  assert.equal(partnerAnswerError({ ...n, round: 2 }, "accept", null, null), null)
  assert.ok(partnerAnswerError({ ...n, status: "accepted" as any }, "accept", null, null))
})
test("diterima otomatis bila memenuhi harga terendah", () => {
  assert.equal(autoAccepts(85_000, 85_000), true); assert.equal(autoAccepts(84_999, 85_000), false); assert.equal(autoAccepts(90_000, null), false)
})
