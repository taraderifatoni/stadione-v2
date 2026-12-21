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
  assert.equal(preflightDecision({ ok: true, reason: "online_eligible", online: true,
    amount: 150000, invoice: "INV" }).ok, true)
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

import { finalizeAcknowledgement } from "../../src/lib/payment/refund-guard.ts"

test("finalize acknowledgement requires explicit ok=true and a valid duplicate flag", () => {
  const ok = finalizeAcknowledgement({ data: { ok: true, duplicate: false, refund_id: "RF-1" }, error: null }, true)
  assert.equal(ok.ok, true); assert.equal(ok.refundId, "RF-1")
  const offline = finalizeAcknowledgement({ data: { ok: true, duplicate: false, refund_id: null }, error: null }, false)
  assert.equal(offline.ok, true)
  for (const bad of [null, {}, { data: null, error: null },
    { data: { ok: "true", duplicate: false, refund_id: "RF" }, error: null },
    { data: { ok: true, refund_id: "RF" }, error: null },
    { data: { ok: true, duplicate: false, refund_id: 12 }, error: null },
    { data: { ok: true, duplicate: false }, error: null },
    { data: { ok: false, duplicate: false, reason: "not_ready" }, error: null },
    { data: { ok: true, duplicate: false, refund_id: "RF" }, error: { message: "db" } }]) {
    assert.equal(finalizeAcknowledgement(bad as any, true).ok, false, JSON.stringify(bad))
  }
})

test("lookup guard rejects malformed correlation fields instead of ignoring them", () => {
  for (const polled of [
    { status: "SUCCESS", refund_id: "RF", amount: "999", invoice_number: "INV" },
    { status: "SUCCESS", refund_id: "RF", amount: Number.NaN },
    { status: "SUCCESS", refund_id: "RF", invoice_number: 12 },
  ]) {
    const v = lookupDecision({ storedId: "RF", storedInvoice: "INV", expectedInvoice: "INV",
      expectedAmount: 150000, polled: polled as any })
    assert.equal(v.verdict, "reject", JSON.stringify(polled))
    assert.match(v.reason, /malformed|conflict/)
  }
})

test("preflight shape validation rejects arbitrary ok=true", () => {
  for (const p of [null, {}, { ok: true }, { ok: true, online: "yes", amount: 1 },
    { ok: true, online: true, amount: 0, invoice: "I" },
    { ok: true, online: true, amount: Number.NaN, invoice: "I" },
    { ok: true, online: true, amount: 150000, invoice: 12 },
    { ok: true, online: false, amount: 150000, invoice: 12 }]) {
    assert.equal(preflightDecision(p as any).ok, false, JSON.stringify(p))
  }
  assert.equal(preflightDecision({ ok: true, online: true, amount: 150000, invoice: "I" }).ok, true)
})
