import test from "node:test"
import assert from "node:assert/strict"
import { safeNextPath, loginUrl } from "../../src/lib/auth-redirect.ts"

test("jalur internal yang diizinkan lolos, termasuk query pilihan lapangan", () => {
  assert.equal(safeNextPath("/venue/futsal-surabaya/booking?court=a&date=2026-12-24&time=19:00"), "/venue/futsal-surabaya/booking?court=a&date=2026-12-24&time=19:00")
  assert.equal(safeNextPath("/booking"), "/booking")
  assert.equal(safeNextPath("/my-bookings"), "/my-bookings")
})

test("alamat luar dan jalur berbahaya kembali ke beranda", () => {
  for (const bad of ["https://evil.test", "//evil.test", "javascript:alert(1)", "/\\evil.test", "evil", "", null, undefined, "/admin", "/api/x"]) {
    assert.equal(safeNextPath(bad as string | null | undefined), "/")
  }
})

test("jalur merch divalidasi oleh aturan merch", () => {
  assert.equal(safeNextPath("/merch/studio/new"), "/merch/studio/new")
})

test("loginUrl menyimpan tujuan", () => {
  assert.equal(loginUrl("/"), "/login")
  assert.equal(loginUrl("/booking?x=1"), "/login?redirect=%2Fbooking%3Fx%3D1")
})
