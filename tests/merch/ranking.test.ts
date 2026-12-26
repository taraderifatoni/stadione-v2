import test from "node:test"
import assert from "node:assert/strict"
import { rankOptions, recommendReason } from "../../src/lib/merch/ranking.ts"

const opt = (name: string, unit: number, over: Record<string, unknown> = {}) => ({
  vendor_name: name, total_idr: unit * 15 + 20000, score: 50, rating: 0, ready_estimate: "2027-01-09", unavailable_reason: undefined, recommended: false, ...over,
})

test("sama-sama baru dan sama cepat: yang lebih murah direkomendasikan", () => {
  const o = [opt("Mitra A", 144000), opt("Mitra B", 115000)]
  rankOptions(o)
  assert.equal(o[0].vendor_name, "Mitra B")
  assert.equal(recommendReason(o[0], o), "Paling hemat")
})

test("seri skor jatuh ke yang lebih murah", () => {
  const o = [opt("A", 120000, { score: 60 }), opt("B", 120000, { score: 60, total_idr: 120000 * 15 + 10000 })]
  rankOptions(o)
  assert.equal(o[0].vendor_name, "B")
})

test("mitra jauh lebih bagus bisa menang walau lebih mahal, alasannya bukan hemat", () => {
  const o = [opt("Murah", 110000, { score: 40 }), opt("Bagus", 125000, { score: 80, rating: 4.8, ready_estimate: "2027-01-05" })]
  rankOptions(o)
  assert.equal(o[0].vendor_name, "Bagus")
  assert.notEqual(recommendReason(o[0], o), "Paling hemat")
})

test("mitra tak tersedia tetap di bawah dan tidak mempengaruhi harga termurah", () => {
  const o = [opt("Tutup", 50000, { unavailable_reason: "Kapasitas" }), opt("A", 120000), opt("B", 118000)]
  rankOptions(o)
  assert.equal(o[2].vendor_name, "Tutup")
  assert.equal(o[0].vendor_name, "B")
})

test("satu mitra saja: alasan netral", () => {
  const o = [opt("A", 120000)]
  assert.equal(recommendReason(o[0], o), "Paling cocok untuk pesananmu")
})
