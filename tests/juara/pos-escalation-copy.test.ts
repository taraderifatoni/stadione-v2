import test from "node:test"
import assert from "node:assert/strict"
import {
  confirmationDiagnosticCode,
  reservationConfirmationFailureMessage,
  reservationPrecheckMessage,
} from "../../src/lib/pos/escalation-copy.ts"

const BOOKING = "00000000-0000-0000-0000-000000000401"

test("cash split precheck escalates to venue manager, never to unavailable Verifikasi Status", () => {
  const m = reservationPrecheckMessage({ split_group: "sg-1", invoice: "INV-123" }, "fallback-id")
  assert.match(m, /Reservasi belum dikonfirmasi/)
  assert.match(m, /pengelola venue \(manager\)/)
  assert.match(m, /Jangan bayar ulang/)
  assert.match(m, /INV-123/)
  assert.doesNotMatch(m, /Verifikasi Status/)
})

test("DOKU-only uncertainty still points to the real verification control", () => {
  const m = reservationPrecheckMessage({ doku_status: "UNCONFIRMED", invoice: "INV-9" }, "fallback-id")
  assert.match(m, /DOKU belum terkonfirmasi/)
  assert.match(m, /Verifikasi Status/)
})

test("confirmation failure copy hides raw RPC/permission detail but keeps a safe booking ref", () => {
  const m = reservationConfirmationFailureMessage(BOOKING)
  assert.match(m, new RegExp(BOOKING))
  assert.match(m, /pengelola venue \(manager\)/)
  assert.match(m, /Jangan bayar ulang/)
  for (const secret of ["permission denied", "w01_confirm_split_reservation", "function", "SECURITY DEFINER"]) {
    assert.doesNotMatch(m, new RegExp(secret, "i"))
  }
})

test("raw detail is reduced to a sanitized diagnostic code only", () => {
  assert.equal(confirmationDiagnosticCode("permission denied for function w01_confirm_split_reservation"), "AUTH")
  assert.equal(confirmationDiagnosticCode("not_pending"), "STATE")
  assert.equal(confirmationDiagnosticCode(null), "OTHER")
})

test("no copy promises automatic recovery for a blocked manual case", () => {
  for (const m of [reservationConfirmationFailureMessage(BOOKING),
                   reservationPrecheckMessage({ split_group: "sg" }, "b1")]) {
    assert.doesNotMatch(m, /otomatis|langsung pulih|recovered/i)
  }
})
