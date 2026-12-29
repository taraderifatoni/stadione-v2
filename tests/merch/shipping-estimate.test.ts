import test from "node:test"
import assert from "node:assert/strict"
import { parcelGrams, pickDestination, pickCheapest, cleanEtd, cityKey } from "../../src/lib/merch/shipping-estimate-core.ts"

test("berat dibulatkan ke atas per kilogram", () => {
  assert.equal(parcelGrams("atasan", 12), 4000) // 12*250+200=3200 -> 4000
  assert.equal(parcelGrams("hoodie", 5), 4000)  // 3200 -> 4000
  assert.equal(parcelGrams("atasan", 1), 1000)
  assert.equal(parcelGrams("tidak-ada", 4), 2000) // produk asing memakai berat atasan
})

test("nama kota dinormalkan", () => {
  assert.equal(cityKey("Kabupaten Sleman"), "sleman")
  assert.equal(cityKey("Kota Yogyakarta"), "yogyakarta")
  assert.equal(cityKey("Kota Administrasi Jakarta Selatan"), "jakarta selatan")
})

test("tujuan dicocokkan dengan provinsi dan jenis kota", () => {
  const rows = [
    { id: 1, province_name: "JAWA TIMUR", city_name: "KEDIRI", district_name: "A" },
    { id: 2, province_name: "JAWA TIMUR", city_name: "KOTA KEDIRI", district_name: "B" },
    { id: 3, province_name: "JAWA BARAT", city_name: "KEDIRI", district_name: "C" },
  ]
  assert.equal(pickDestination(rows, "Jawa Timur", "Kota Kediri"), 2)
  assert.equal(pickDestination(rows, "Jawa Timur", "Kabupaten Kediri"), 1)
  assert.equal(pickDestination(rows, "Bali", "Kota Kediri"), null)
  assert.equal(pickDestination(null, "Jawa Timur", "Kota Kediri"), null)
})

test("DI Yogyakarta dan DKI cocok dengan penulisan kurir", () => {
  const rows = [{ id: 9, province_name: "DI YOGYAKARTA", city_name: "SLEMAN" }, { id: 8, province_name: "DKI JAKARTA", city_name: "JAKARTA SELATAN" }]
  assert.equal(pickDestination(rows, "Daerah Istimewa Yogyakarta", "Kabupaten Sleman"), 9)
  assert.equal(pickDestination(rows, "Daerah Khusus Ibukota Jakarta", "Kota Administrasi Jakarta Selatan"), 8)
})

test("opsi termurah dipilih, baris rusak diabaikan", () => {
  const r = pickCheapest([
    { name: "JNE", service: "REG", cost: 28000, etd: "2-3 day" },
    { name: "J&T", service: "EZ", cost: 24000, etd: "3 day" },
    { name: "X", service: "Y", cost: 0, etd: "1 day" },
    { name: "Z", service: "Y", cost: -5 },
    null,
  ])
  assert.deepEqual(r, { idr: 24000, courier: "J&T", service: "EZ", etd: "3 hari" })
  assert.equal(pickCheapest([]), null)
  assert.equal(pickCheapest("x"), null)
})

test("waktu tiba dirapikan", () => {
  assert.equal(cleanEtd("2-3 day"), "2-3 hari")
  assert.equal(cleanEtd("1 - 2 HARI"), "1-2 hari")
  assert.equal(cleanEtd("2"), "2 hari")
  assert.equal(cleanEtd(""), "")
})
