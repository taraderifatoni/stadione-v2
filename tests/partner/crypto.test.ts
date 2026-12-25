import test from "node:test"
import assert from "node:assert/strict"
import { decryptAccountNumber, encryptAccountNumber, payoutKeyConfigured } from "../../src/lib/partner/crypto.ts"
import { staffLink } from "../../src/lib/cs/access.ts"

test("rekening: terenkripsi, bisa dibuka kembali, setiap enkripsi berbeda", () => {
  process.env.PAYOUT_ENCRYPTION_KEY = "a".repeat(64)
  assert.ok(payoutKeyConfigured())
  const a = encryptAccountNumber("1234567890"), b = encryptAccountNumber("1234567890")
  assert.ok(a.startsWith("enc:v1:") && !a.includes("1234567890"))
  assert.notEqual(a, b)
  assert.equal(decryptAccountNumber(a), "1234567890")
  assert.equal(decryptAccountNumber("9876543210"), "9876543210") // data lama tanpa enkripsi
})
test("rekening: ciphertext rusak atau kunci salah ditolak", () => {
  process.env.PAYOUT_ENCRYPTION_KEY = "b".repeat(64)
  const enc = encryptAccountNumber("1234567890")
  assert.throws(() => decryptAccountNumber(enc.slice(0, -2) + "AA"))
  process.env.PAYOUT_ENCRYPTION_KEY = "c".repeat(64)
  assert.throws(() => decryptAccountNumber(enc))
})
test("rekening: tanpa kunci ditolak (gagal tertutup)", () => {
  delete process.env.PAYOUT_ENCRYPTION_KEY
  assert.equal(payoutKeyConfigured(), false)
  assert.throws(() => encryptAccountNumber("1234567890"))
})
test("tautan percakapan menuju tempat kerja masing-masing", () => {
  assert.equal(staffLink("venue", "c1", "gor-a"), "/admin/w/gor-a/bantuan?c=c1")
  assert.equal(staffLink("vendor", "c1"), "/merch/partner/bantuan?c=c1")
  assert.equal(staffLink("admin", "c1"), "/admin/cs/c1")
  assert.equal(staffLink("venue", "c1", null), "/admin/cs/c1")
})
