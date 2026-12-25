import test from "node:test"
import assert from "node:assert/strict"
import { isVerified, verificationReason } from "../../src/lib/auth/verification.ts"

test("email belum dikonfirmasi: tidak terverifikasi", () => {
  assert.equal(isVerified({ email_confirmed_at: null, identities: [{ provider: "email" }], app_metadata: { provider: "email" } }), false)
})
test("email sudah dikonfirmasi lewat tautan", () => {
  assert.equal(verificationReason({ email_confirmed_at: "2026-12-25T00:00:00Z" }), "email")
})
test("masuk dengan Google dianggap terverifikasi walau belum ada konfirmasi", () => {
  assert.equal(verificationReason({ email_confirmed_at: null, identities: [{ provider: "google", identity_data: { email_verified: true } }] }), "google")
  assert.equal(verificationReason({ app_metadata: { provider: "google", providers: ["google"] } }), "google")
})
test("Google dengan email_verified false tidak dihitung", () => {
  assert.equal(isVerified({ identities: [{ provider: "google", identity_data: { email_verified: false } }] }), false)
})
test("user_metadata tidak bisa dipakai memalsukan verifikasi", () => {
  assert.equal(isVerified({ user_metadata: { email_verified: true } } as never), false)
})
test("tanpa pengguna: tidak terverifikasi", () => {
  assert.equal(isVerified(null), false)
})
