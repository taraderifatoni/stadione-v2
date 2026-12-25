import test from "node:test"
import assert from "node:assert/strict"
import {
  readyAt, rushFee, rushAllowed, qtyError, canNegotiate, validateOffer, partnerAnswerError, autoAccepts,
} from "../../src/lib/merch/partner-rules.ts"

const wib = (s: string) => new Date(`${s}+07:00`)
const show = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 16)

test("konfirmasi tgl 1 sebelum 16.00 WIB: siap tgl 11 jam 10.00 WIB", () => {
  assert.equal(show(readyAt(wib("2027-01-01T15:59:00"))), "2027-01-11T10:00")
  assert.equal(show(readyAt(wib("2027-01-01T00:00:00"))), "2027-01-11T10:00")
})
test("konfirmasi jam 16.00 atau lebih dihitung besok: tgl 12", () => {
  assert.equal(show(readyAt(wib("2027-01-01T16:00:00"))), "2027-01-12T10:00")
  assert.equal(show(readyAt(wib("2027-01-01T23:59:00"))), "2027-01-12T10:00")
})
test("pergantian bulan dan tahun", () => {
  assert.equal(show(readyAt(wib("2026-12-25T17:00:00"))), "2027-01-05T10:00")
  assert.equal(show(readyAt(wib("2027-02-20T09:00:00"))), "2027-03-02T10:00")
})
test("zona waktu: 23.30 UTC sudah hari berikutnya di WIB", () => {
  assert.equal(show(readyAt(new Date("2026-12-25T23:30:00Z"))), "2027-01-05T10:00")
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
