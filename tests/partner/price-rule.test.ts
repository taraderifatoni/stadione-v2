import test from "node:test"
import assert from "node:assert/strict"
import { isRealPrice, OWNER_PRICE_RULE } from "../../src/lib/booking/eligibility.ts"
import { maskAccountNumber, parseAccountNumber } from "../../src/lib/partner/banks.ts"

test("harga bawaan impor tetap dianggap bawaan (venue lama tidak berubah)", () => {
  assert.equal(isRealPrice("Weekday", 100000), false)
  assert.equal(isRealPrice(null, "150000"), false)
  assert.equal(isRealPrice("Weekend", 120000), true)
})

test("harga yang diisi pengelola selalu sungguhan, termasuk Rp100.000 dan Rp150.000", () => {
  assert.equal(isRealPrice(OWNER_PRICE_RULE, 100000), true)
  assert.equal(isRealPrice(OWNER_PRICE_RULE, 150000), true)
})

test("nomor rekening disamarkan kecuali empat digit terakhir", () => {
  assert.equal(maskAccountNumber("1234567890"), "••••••7890")
  assert.equal(maskAccountNumber("1234"), "1234")
})

test("nomor rekening hanya angka 6-20", () => {
  assert.equal(parseAccountNumber("123 456-7890"), "1234567890")
  assert.equal(parseAccountNumber("12345"), null)
  assert.equal(parseAccountNumber("12ab5678"), null)
})
