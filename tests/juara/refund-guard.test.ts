import test from "node:test"
import assert from "node:assert/strict"
import { lookupDecision, preflightDecision } from "../../src/lib/payment/refund-guard.ts"

const base = {
  storedId: "RF-1", storedInvoice: "INV-1", expectedInvoice: "INV-1", expectedAmount: 150000,
}

test("preflight rejects missing/unavailable/ok!==true without exception", () => {
  assert.deepEqual(preflightDecision(null), { ok: false, reason: "preflight_unavailable" })
  assert.deepEqual(preflightDecision({}), { ok: false, reason: "preflight_unavailable" })
  assert.deepEqual(preflightDecision({ ok: false, reason: "foreign_venue" }),
    { ok: false, reason: "foreign_venue" })
  assert.equal(preflightDecision({ ok: true, reason: "online_eligible" }).ok, true)
})

test("lookup guard settles only on truthful SUCCESS matching stored identity and amount", () => {
  assert.equal(lookupDecision({ ...base, polled: { status: "SUCCESS", refund_id: "RF-1" } }).verdict, "settle")
  assert.equal(lookupDecision({ ...base, polled: { status: "PROCESSING", refund_id: "RF-1" } }).verdict, "pending")
  assert.equal(lookupDecision({ ...base, polled: { status: "FAILED", refund_id: "RF-1" } }).verdict, "failed")
})

test("lookup guard treats null/unavailable/malformed as unknown, never settle", () => {
  for (const polled of [null, {}, { status: 123 }, { status: "SUCCESS_WITHOUT_PROOF" },
                        { status: "SUCCESS", refund_id: 42 }]) {
    const v = lookupDecision({ ...base, polled: polled as any })
    assert.equal(v.verdict === "settle", false, JSON.stringify(polled))
  }
})

test("lookup guard rejects conflicting provider identity, amount, invoice and corrupt attempt", () => {
  const cases = [
    { polled: { status: "SUCCESS", refund_id: "RF-OTHER" }, reason: "provider_identity_conflict" },
    { polled: { status: "SUCCESS", refund_id: "RF-1", amount: 1 }, reason: "provider_amount_conflict" },
    { polled: { status: "SUCCESS", refund_id: "RF-1", invoice_number: "INV-FOREIGN" }, reason: "provider_invoice_conflict" },
  ]
  for (const c of cases) {
    assert.deepEqual(lookupDecision({ ...base, polled: c.polled }), { verdict: "reject", reason: c.reason })
  }
  assert.deepEqual(lookupDecision({ ...base, storedInvoice: "INV-OLD",
    polled: { status: "SUCCESS", refund_id: "RF-1" } }), { verdict: "reject", reason: "attempt_invoice_conflict" })
})

test("null stored provider ID is allowed to reconcile by original durable identity", () => {
  const v = lookupDecision({ ...base, storedId: null,
    polled: { status: "SUCCESS", refund_id: "RF-RECOVERED" } })
  assert.equal(v.verdict, "settle")
})
