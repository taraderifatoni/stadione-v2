import test from "node:test"
import assert from "node:assert/strict"
import { classifyRefundResponse, classifyRefundNetworkError } from "../../src/lib/pos/refund-ui.ts"

test("HTTP202 / pending is never success", () => {
  const r = classifyRefundResponse(202, { success: true, pending: true, refund_id: "X" })
  assert.equal(r.kind, "pending")
  assert.match(r.message, /belum dikonfirmasi di aplikasi ini/)
  assert.match(r.message, /Jangan ajukan refund ulang/)
  assert.match(r.message, /verifikasi manual/)
  assert.doesNotMatch(r.message, /dana belum dikurangi|diverifikasi ulang server|otomatis/i)
})

test("confirmed 200 success variants are explicit", () => {
  assert.equal(classifyRefundResponse(200, { success: true, reconciled: true }).kind, "success")
  assert.equal(classifyRefundResponse(200, { success: true, duplicate: true }).kind, "success")
  assert.match(classifyRefundResponse(200, { success: true, reconciled: true }).message, /server/)
  assert.match(classifyRefundResponse(200, { success: true, refund_id: "X" }).message, /selesai/)
})

test("502 / 4xx / malformed / empty are failures, never success", () => {
  assert.equal(classifyRefundResponse(502, { error: "Refund provider gagal" }).kind, "failure")
  assert.equal(classifyRefundResponse(409, { error: "sudah direfund" }).kind, "failure")
  assert.equal(classifyRefundResponse(200, null, true).kind, "failure")
  assert.equal(classifyRefundResponse(200, {}).kind, "failure")
  assert.equal(classifyRefundResponse(0, null).kind, "failure")
  assert.equal(classifyRefundResponse(502, { pending: true, error: "provider down" }).kind, "failure")
  assert.match(classifyRefundResponse(502, { error: "Refund provider gagal" }).message, /Refund provider gagal/)
})

test("network error is failure with explicit no-local-write wording", () => {
  const r = classifyRefundNetworkError()
  assert.equal(r.kind, "failure")
  assert.match(r.message, /Tidak ada perubahan status lokal/)
})
