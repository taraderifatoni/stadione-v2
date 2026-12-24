import test from "node:test"
import assert from "node:assert/strict"
import {
  slugify,
  sanitizeSlug,
  roundToStep,
  stepValue,
  priceWithMargin,
  suggestSku,
  subsidyFromPct,
  halfAmount,
} from "../../src/lib/merch/form-helpers.ts"

test("slugify mengubah nama toko/vendor menjadi huruf kecil dengan tanda hubung", () => {
  assert.equal(slugify("Garuda FC Bandung"), "garuda-fc-bandung")
  assert.equal(slugify("  Konveksi -- Jaya 99!  "), "konveksi-jaya-99")
  assert.equal(slugify("Café & Olahraga"), "cafe-olahraga")
  assert.equal(slugify("___"), "")
  assert.equal(slugify("a".repeat(60)).length, 48)
  assert.equal(slugify("toko-sangat-panjang-sekali-namanya-melebihi-batas-maksimal-48").endsWith("-"), false)
})

test("sanitizeSlug mempertahankan karakter valid dan membatasi panjang", () => {
  assert.equal(sanitizeSlug("Jersey_Komunitas 01"), "jerseykomunitas01")
  assert.equal(sanitizeSlug("toko--baru---jogja"), "toko-baru-jogja")
  assert.equal(sanitizeSlug("a".repeat(60), 48).length, 48)
})

test("roundToStep membulatkan ke kelipatan stepper dan menghormati batas min/max", () => {
  assert.equal(roundToStep(89400, 1000, 1000, 100_000_000), 89000)
  assert.equal(roundToStep(89600, 1000, 1000, 100_000_000), 90000)
  assert.equal(roundToStep(72400, 5000, 5000, 100000), 70000)
  assert.equal(roundToStep(72600, 5000, 5000, 100000), 75000)
  assert.equal(roundToStep(500, 1000, 1000, 100000), 1000)
  assert.equal(roundToStep(150000, 5000, 5000, 100000), 100000)
  assert.equal(roundToStep(Number.NaN, 1000, 1000, 100000), 1000)
})

test("stepValue menaikkan dan menurunkan nilai ke kelipatan berikutnya dalam batas", () => {
  assert.equal(stepValue(12, 1, 1, 1, 10000), 13)
  assert.equal(stepValue(1, -1, 1, 1, 10000), 1)
  assert.equal(stepValue(10000, 1, 1, 1, 10000), 10000)
  assert.equal(stepValue(89000, 1, 1000, 1000, 100_000_000), 90000)
  assert.equal(stepValue(89000, -1, 1000, 1000, 100_000_000), 88000)
  assert.equal(stepValue(73500, -1, 5000, 5000, 73500), 70000)
  assert.equal(stepValue(70000, -1, 5000, 5000, 73500), 65000)
  assert.equal(stepValue(73500, 1, 5000, 5000, 73500), 73500)
  assert.equal(stepValue(70000, 1, 5000, 5000, 73500), 73500)
})

test("priceWithMargin menghitung contoh harga jual dengan pembulatan 1.000", () => {
  assert.equal(priceWithMargin(89000, 0), 89000)
  assert.equal(priceWithMargin(89000, 20), 107000)
  assert.equal(priceWithMargin(100000, 25), 125000)
  assert.equal(priceWithMargin(89000, 100), 178000)
  assert.equal(priceWithMargin(89000, -10), 89000)
})

test("suggestSku menyarankan SKU valid dari kategori dan motif", () => {
  assert.equal(suggestSku("Bola", "Orbit"), "BOLA-ORBIT")
  assert.equal(suggestSku("Tote bag", "Horizon"), "TOTE-BAG-HORIZON")
  assert.equal(suggestSku("Kaos", ""), "KAOS")
  const sku = suggestSku("Badminton", "Motif Sangat Panjang Sekali Namanya")
  assert.match(sku, /^[A-Z0-9][A-Z0-9-]{2,31}$/)
})

test("subsidyFromPct menghitung nominal subsidi dari persentase dalam batas server", () => {
  assert.equal(subsidyFromPct(5_000_000, 10), 500_000)
  assert.equal(subsidyFromPct(5_000_000, 25), 1_250_000)
  assert.equal(subsidyFromPct(5_000_000, 50), 2_500_000)
  assert.equal(subsidyFromPct(5_000_000, 100), 5_000_000)
  assert.equal(subsidyFromPct(200_000, 10), 50_000)
  assert.equal(subsidyFromPct(100_000_000, 100), 50_000_000)
})

test("halfAmount menghitung setengah nominal dibulatkan ke kelipatan 5.000", () => {
  assert.equal(halfAmount(150000, 5000), 75000)
  assert.equal(halfAmount(89000, 5000), 45000)
  assert.equal(halfAmount(4000, 5000), 2000)
  assert.equal(halfAmount(0, 5000), 0)
})
