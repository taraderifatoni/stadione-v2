import test from "node:test"
import assert from "node:assert/strict"
import { maskContacts, MASK } from "../../src/lib/merch/chat-mask.ts"

const hidden = (s: string) => assert.ok(maskContacts(s).masked, `harus disamarkan: ${s}`)
const clean = (s: string) => assert.equal(maskContacts(s).masked, false, `jangan disamarkan: ${s}`)

test("nomor HP berbagai bentuk", () => {
  for (const s of ["hubungi 081234567890", "wa 0812-3456-7890 ya", "+62 812 3456 7890", "0 8 1 2 3 4 5 6 7 8 9 0",
    "nol delapan satu dua tiga empat lima enam tujuh delapan", "plus enam dua 812 345 678", "zero eight one two three four five six"]) hidden(s)
})
test("email berbagai bentuk", () => {
  for (const s of ["nama@gmail.com", "nama (at) gmail (dot) com", "nama at gmail dot com", "nama [at] gmail.com"]) hidden(s)
})
test("tautan dan akun", () => {
  for (const s of ["https://wa.me/62812", "www.toko.id", "toko.com/abc", "@betajaya.jogja", "ig: betajaya", "wa: 08"]) hidden(s)
})
test("pesan biasa dan harga tidak disamarkan", () => {
  for (const s of ["Jersey 15 pcs total Rp 1.825.000 ya", "Bisa selesai tanggal 22 Januari?", "Ukuran XL 3 pcs, L 12 pcs",
    "Harga Rp 12.500.000 untuk 100 pcs", "Saya mau tanya soal bahan dan warna", "Tiga jersey ukuran lima belas"]) clean(s)
})
test("hasil memuat penanda dan jenisnya", () => {
  const r = maskContacts("telepon 081234567890 atau nama@gmail.com")
  assert.ok(r.text.includes(MASK)); assert.ok(!/\d{6}/.test(r.text)); assert.ok(!r.text.includes("gmail"))
  assert.deepEqual(r.kinds.sort(), ["email", "telepon"])
})
