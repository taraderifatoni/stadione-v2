import test from "node:test"
import assert from "node:assert/strict"
import {
  buildDokuStringToSign,
  computeDokuSignature,
  extractDokuHeaders,
  verifyDokuNotification,
} from "../../src/lib/doku/notification.ts"
import { resolvePaymentAmount, buildDokuInvoice } from "../../src/lib/payment/amount.ts"

// DOKU official notification spec:
// https://developers.doku.com/get-started-with-doku-api/notification/best-practice

const secret = "secret-key"
const target = "/payments/notifications"
const now = new Date("2026-11-24T12:00:00Z")
const rawBody = '{"order":{"invoice_number":"INV-ABC-1"}}'
const headers = {
  "client-id": "MCH-123",
  "request-id": "req-1",
  "request-timestamp": "2026-11-24T12:00:00Z",
  signature: "HMACSHA256=placeholder",
}

function signedHeaders(body = rawBody) {
  const h = extractDokuHeaders(headers)!
  const sig = computeDokuSignature(secret, buildDokuStringToSign(body, target, h))
  return { ...h, signature: sig }
}

test("DOKU notification: valid HMAC accepted", () => {
  const h = signedHeaders()
  assert.equal(verifyDokuNotification({ secret, target, rawBody, headers: h, now }), true)
})

test("DOKU notification: tampered body rejected", () => {
  const h = signedHeaders()
  assert.equal(verifyDokuNotification({ secret, target, rawBody: rawBody + " ", headers: h, now }), false)
})

test("DOKU notification: expired timestamp rejected", () => {
  const h = signedHeaders()
  assert.equal(verifyDokuNotification({ secret, target, rawBody, headers: h, now: new Date("2026-11-24T12:10:00Z") }), false)
})

test("DOKU notification: missing header rejected", () => {
  assert.equal(extractDokuHeaders({ "client-id": "MCH-123" }), null)
})

test("payment amount: derived from server price, never client amount", () => {
  assert.equal(resolvePaymentAmount({ bookingFinalPrice: "150000" }), 150000)
  assert.equal(resolvePaymentAmount({ planPrice: 99000 }), 99000)
  assert.throws(() => resolvePaymentAmount({ bookingFinalPrice: 0 }), /server-side/)
  assert.throws(() => resolvePaymentAmount({}), /server-side/)
})

test("payment invoice: stable prefix and reference", () => {
  assert.match(buildDokuInvoice("abcdefgh-1234", new Date(0)), /^INV-abcdefgh-/)
})
