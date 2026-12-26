import test from "node:test"
import assert from "node:assert/strict"
import { priceOrder, sizeSteps } from "../../src/lib/merch/price-list.ts"

const base = { item: "atasan", pkg: "standar", sleeve: "Pendek", collar: "Bulat" }
const p = (qty: number, extra: Record<string, unknown> = {}) =>
  priceOrder({ ...base, qty, sizes: Array(qty).fill("L"), ...extra } as any)

test("harga dasar tiap paket dan produk", () => {
  assert.equal(p(12).unit_idr, 115000)
  assert.equal(priceOrder({ item: "hoodie", pkg: "premium", qty: 12, sizes: [] }).unit_idr, 230000)
  assert.equal(priceOrder({ item: "setelan", pkg: "ekonomis", qty: 12, sizes: [] }).unit_idr, 135000)
})
test("batas pesanan kecil: 4 ditolak di tempat lain, 5 dan 7 +25.000, 8 dan 11 +15.000, 12 dan 13 normal", () => {
  assert.equal(p(5).addons_idr, 5 * 25000)
  assert.equal(p(7).addons_idr, 7 * 25000)
  assert.equal(p(8).addons_idr, 8 * 15000)
  assert.equal(p(11).addons_idr, 11 * 15000)
  assert.equal(p(12).addons_idr, 0)
  assert.equal(p(13).addons_idr, 0)
})
test("susulan tidak kena biaya pesanan kecil", () => assert.equal(p(2, { followup: true }).addons_idr, 0))
test("ukuran besar: 2XL +10.000, 3XL +20.000 per jersey", () => {
  assert.equal(sizeSteps("XL"), 0); assert.equal(sizeSteps("2XL"), 1); assert.equal(sizeSteps("3XL"), 2)
  const r = priceOrder({ ...base, qty: 12, sizes: [...Array(10).fill("L"), "2XL", "3XL"] } as any)
  assert.equal(r.addons_idr, 30000)
})
test("lengan panjang dan kerah polo: masing-masing sekali per jersey", () => {
  assert.equal(p(12, { sleeve: "Panjang" }).addons_idr, 12 * 15000)
  assert.equal(p(12, { collar: "Polo" }).addons_idr, 12 * 15000)
  assert.equal(p(12, { sleeve: "Panjang", collar: "V" }).addons_idr, 12 * 30000)
  assert.equal(p(12, { collar: "Bulat" }).addons_idr, 0)
})
test("tambahan per titik dan batas produk", () => {
  assert.equal(p(12, { extras: [{ type: "bordir", spots: 2 }] }).addons_idr, 2 * 12 * 15000)
  assert.ok(p(12, { extras: [{ type: "zip_waterproof", spots: 1 }] }).error)
  assert.equal(priceOrder({ item: "jaket", pkg: "standar", qty: 12, sizes: [], extras: [{ type: "zip_waterproof", spots: 1 }] }).addons_idr, 12 * 30000)
  assert.ok(p(12, { extras: [{ type: "mantra", spots: 1 }] }).error)
})
test("gabungan: 8 pcs, 2XL, lengan panjang, kerah polo", () => {
  const r = priceOrder({ ...base, qty: 8, sizes: [...Array(7).fill("M"), "2XL"], sleeve: "Panjang", collar: "Polo" } as any)
  assert.equal(r.base_idr, 8 * 115000)
  assert.equal(r.addons_idr, 8 * 15000 + 10000 + 8 * 15000 + 8 * 15000)
})
test("angka dari tabel admin menggantikan bawaan", () => {
  assert.equal(priceOrder({ ...base, qty: 12, sizes: [] } as any, { "base.atasan.standar": 120000 }).unit_idr, 120000)
})
test("input aneh ditolak", () => {
  assert.ok(priceOrder({ item: "x", pkg: "standar", qty: 5, sizes: [] }).error)
  assert.ok(priceOrder({ item: "atasan", pkg: "x", qty: 5, sizes: [] }).error)
  assert.ok(priceOrder({ item: "atasan", pkg: "standar", qty: 0, sizes: [] }).error)
})

import { sellFromPartner, partnerFromSell, maxPartnerForList } from "../../src/lib/merch/price-list.ts"
test("harga jual = harga mitra + 15%, dibulatkan ke atas Rp1.000", () => {
  assert.equal(sellFromPartner(100000), 115000)
  assert.equal(sellFromPartner(80000), 92000)
  assert.equal(sellFromPartner(81000), 94000) // 93.150 -> 94.000
  assert.equal(sellFromPartner(100001), 116000)
  assert.equal(sellFromPartner(1000), 2000) // 1.150 -> 2.000
})
test("batas harga mitra terhadap daftar: standar 115.000 muat sampai 100.000", () => {
  assert.equal(maxPartnerForList(115000), 100000)
  assert.equal(sellFromPartner(maxPartnerForList(115000)) <= 115000, true)
  assert.equal(sellFromPartner(maxPartnerForList(115000) + 1) > 115000, true)
})
test("jumlah bagian mitra + Stadione = harga jual, di semua kasus", () => {
  const cases: any[] = [
    { qty: 12, partnerUnit: 100000 }, { qty: 5, partnerUnit: 81000 }, { qty: 7, partnerUnit: 77777 },
    { qty: 11, sizes: ["2XL", "3XL"], sleeve: "Panjang", collar: "Polo" }, { qty: 13, agreedSellUnit: 108000 },
    { qty: 30, partnerUnit: 95000, extras: [{ type: "bordir", spots: 3 }] }, { qty: 2, followup: true, partnerUnit: 90000 },
  ]
  for (const c of cases) {
    const r = priceOrder({ item: "atasan", pkg: "standar", sizes: c.sizes || Array(c.qty).fill("L"), ...c } as any)
    assert.equal(r.partner_goods_idr + r.platform_idr, r.base_idr + r.addons_idr, JSON.stringify(c))
    assert.ok(r.platform_idr >= 0, "margin tidak negatif " + JSON.stringify(c))
  }
})
test("mitra menerima harga sepakatnya penuh; biaya tambahan dibagi 1,15", () => {
  const r = priceOrder({ item: "atasan", pkg: "standar", qty: 8, sizes: Array(8).fill("L"), partnerUnit: 90000 } as any)
  assert.equal(r.unit_idr, 104000) // 103.500 -> 104.000
  assert.equal(r.partner_unit_idr, 90000)
  assert.equal(r.addons_idr, 8 * 15000)
  assert.equal(r.partner_goods_idr, 90000 * 8 + Math.floor(120000 / 1.15))
  assert.equal(r.source, "mitra")
})
test("nego: harga jual sepakat menjadi bagian mitra = jual / 1,15 dibulatkan bawah", () => {
  const r = priceOrder({ item: "atasan", pkg: "standar", qty: 15, sizes: Array(15).fill("L"), partnerUnit: 100000, agreedSellUnit: 108000 } as any)
  assert.equal(r.unit_idr, 108000); assert.equal(r.partner_unit_idr, 93913); assert.equal(r.source, "nego")
})
