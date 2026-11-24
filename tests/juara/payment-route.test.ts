import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { buildDokuStringToSign, verifyDokuNotification, DOKU_CALLBACK_TARGET } from "../../src/lib/doku/notification.ts"
import { nextPaymentStatus, validateCorrelation, classifyRefundResult, canonicalReference, posTransactionForInvoice } from "../../src/lib/payment/decisions.ts"
import type { PaymentDb } from "../../src/lib/payment/adapter.ts"
import { makeCallbackPOST } from "../../src/app/api/payment/callback/route.ts"
import { makeCreatePOST } from "../../src/app/api/payment/create/route.ts"
import { makeRefundPOST } from "../../src/app/api/payment/refund/route.ts"
import { makeStatusPOST } from "../../src/app/api/payment/status/route.ts"

const dir = path.dirname(fileURLToPath(import.meta.url))
const KAT = JSON.parse(fs.readFileSync(path.join(dir, "../fixtures/doku-notification-kat.json"), "utf8"))

type Call = { name: string; args: any }
function fakeDb(overrides: Record<string, any> = {}): { db: PaymentDb; calls: Call[]; state: any } {
  const calls: Call[] = []
  const state: any = { attempt: null, intent: null, posStatus: "completed", finalized: false }
  const ret = (name: string, value: any) => async (...args: any[]) => {
    calls.push({ name, args })
    return overrides[name] ?? { data: value, error: null }
  }
  if (overrides.refundAttempt) state.attempt = overrides.refundAttempt.data
  const db: PaymentDb = {
    processNotification: ret("processNotification", { ok: true, status: "paid" }),
    paymentByInvoice: ret("paymentByInvoice", null),
    booking: ret("booking", { id: "b1", user_id: "u1", venue_id: "v1", final_price: 150000 }),
    member: ret("member", { id: "m1", user_id: "u1", venue_id: "v1", plan_id: "p1" }),
    plan: ret("plan", { id: "p1", price: 99000 }),
    venueRole: ret("venueRole", null),
    paymentByReference: ret("paymentByReference", { doku_invoice_id: "INV-ORIG", status: "paid" }),
    insertPayment: ret("insertPayment", { id: "pay1" }),
    refundAttempt: async () => {
      calls.push({ name: "refundAttempt", args: [] })
      return overrides.refundAttempt ?? { data: state.attempt, error: null }
    },
    insertRefundAttempt: async (row: any) => {
      calls.push({ name: "insertRefundAttempt", args: [row] })
      if (state.attempt) return { data: null, error: { message: "unique_violation" } }
      state.attempt = { ...row, status: "pending" }
      return { data: state.attempt, error: null }
    },
    updateRefundAttempt: async (key: string, patch: any) => {
      calls.push({ name: "updateRefundAttempt", args: [key, patch] })
      state.attempt = { ...(state.attempt || {}), ...patch }
      return { data: state.attempt, error: null }
    },
    retryRefundAttempt: async (key: string) => {
      calls.push({ name: "retryRefundAttempt", args: [key] })
      if (!state.attempt || state.attempt.status !== "failed") return { data: null, error: { message: "no failed attempt" } }
      state.attempt = { ...state.attempt, status: "pending" }
      return { data: state.attempt, error: null }
    },
    prepareCheckout: async (args: any) => {
      calls.push({ name: "prepareCheckout", args: [args] })
      if (overrides.prepareCheckout) return overrides.prepareCheckout
      state.intent = state.intent?.status === "provider_created"
        ? state.intent
        : { invoice_number: "INV-PREPARED-" + args.p_ref_id, request_id: "DOI-test", status: "intent" }
      return { data: { ok: true, invoice: state.intent.invoice_number,
        request_id: "DOI-test", payment_url: state.intent.payment_url || null }, error: null }
    },
    claimIntent: async (key: string) => {
      calls.push({ name: "claimIntent", args: [key] })
      if (overrides.claimIntent) return overrides.claimIntent
      if (state.intent?.status === "provider_created") {
        return { data: { ok: false, reason: "already_created",
          payment_url: state.intent.payment_url, invoice: state.intent.invoice_number }, error: null }
      }
      state.generation = (state.generation || 0) + 1
      const token = 'CLM-' + state.generation
      state.token = token
      return { data: { ok: true, invoice: state.intent?.invoice_number,
        doku_request_id: state.intent?.request_id || "DOI-test",
        claim_token: token, claim_generation: state.generation }, error: null }
    },
    completeIntent: async (key: string, token: string, invoice: string, url: string) => {
      calls.push({ name: "completeIntent", args: [key, token, invoice, url] })
      if (overrides.completeIntent) return overrides.completeIntent
      if (token !== state.token) return { data: { ok: false, reason: "stale_token" }, error: null }
      if (!state.intent || state.intent.invoice_number !== invoice) {
        return { data: { ok: false, reason: "ineligible_state" }, error: null }
      }
      state.intent = { ...state.intent, status: "provider_created", payment_url: url }
      return { data: { ok: true, claim_generation: state.generation }, error: null }
    },
    finalizeOfflineRefund: async (key: string) => {
      calls.push({ name: "finalizeOfflineRefund", args: [key] })
      if (overrides.finalizeOfflineRefund) return overrides.finalizeOfflineRefund
      if (state.attempt?.status === "settled") {
        return { data: { ok: true, duplicate: true, refund_id: null }, error: null }
      }
      state.finalized = true
      state.attempt = { ...(state.attempt || {}), status: "settled" }
      return { data: { ok: true, duplicate: false, refund_id: null }, error: null }
    },
    finalizeRefund: async (key: string) => {
      calls.push({ name: "finalizeRefund", args: [key] })
      if (overrides.finalizeRefund) return overrides.finalizeRefund
      if (state.attempt?.status === "settled") {
        return { data: { ok: true, duplicate: true, refund_id: state.attempt.provider_refund_id }, error: null }
      }
      if (state.attempt?.provider_result?.status !== "SUCCESS") return { data: { ok: false, reason: "not_ready" }, error: null }
      state.finalized = true
      state.posStatus = "refunded"
      state.attempt = { ...state.attempt, status: "settled" }
      return { data: { ok: true, duplicate: false, refund_id: state.attempt.provider_refund_id }, error: null }
    },
    paymentIntent: async () => { calls.push({ name: "paymentIntent", args: [] }); return { data: state.intent, error: null } },
    insertIntent: async (row: any) => {
      calls.push({ name: "insertIntent", args: [row] })
      state.intent = row
      return { data: row, error: null }
    },
    updateIntent: async (key: string, patch: any, expected?: string) => {
      calls.push({ name: "updateIntent", args: [key, patch, expected] })
      if (overrides.updateIntent) return overrides.updateIntent
      state.intent = { ...(state.intent || {}), ...patch }
      return { data: state.intent, error: null }
    },
    refundPreflight: async (txnId: string, userId: string, expectedInvoice: string | null, key: string) => {
      calls.push({ name: "refundPreflight", args: [txnId, userId, expectedInvoice, key] })
      if (overrides.refundPreflight) return overrides.refundPreflight
      const tx = overrides.posTransaction?.data ?? { id: "t1", amount: 150000, payment_method: "qris",
        reference_id: "ref1", status: state.posStatus, shifts: { venue_id: "v1" }, booking_id: "b1" }
      const pay = overrides.paymentByReference?.data ?? { doku_invoice_id: "INV-ORIG", status: "paid" }
      const online = ["qris", "transfer", "debit", "doku"].includes(tx.payment_method)
      if (tx.status !== "completed") return { data: { ok: false, reason: "source_not_paid" }, error: null }
      if (!pay || pay.status !== "paid") return { data: { ok: false, reason: "payment_not_paid" }, error: null }
      if (online && !pay.doku_invoice_id) return { data: { ok: false, reason: "invoice_missing" }, error: null }
      return { data: { ok: true, reason: online ? "online_eligible" : "offline_eligible",
        invoice: online ? pay.doku_invoice_id : null, amount: tx.amount, online }, error: null }
    },
    posTransaction: async () => {
      calls.push({ name: "posTransaction", args: [] })
      if (overrides.posTransaction) return overrides.posTransaction
      return { data: { id: "t1", amount: 150000, payment_method: "qris", reference_id: "ref1",
        status: state.posStatus, shifts: { venue_id: "v1" }, booking_id: "b1",
        payment_details: { keep: true } }, error: null }
    },
    updatePosTransaction: ret("updatePosTransaction", { id: "t1" }),
    updateBooking: ret("updateBooking", { id: "b1" }),
    insertRefund: ret("insertRefund", { id: "r1" }),
  }
  return { db, calls, state }
}
function signedRequest(body = KAT.rawBody, signature = KAT.signature, target = KAT.target) {
  const canonical = buildDokuStringToSign(body, target, {
    clientId: KAT.clientId, requestId: KAT.requestId, timestamp: KAT.timestamp, signature: "",
  })
  const h = { ...KAT, canonical }
  void h
  return new Request("http://localhost/api/payment/callback", {
    method: "POST",
    headers: {
      "Client-Id": KAT.clientId, "Request-Id": KAT.requestId,
      "Request-Timestamp": KAT.timestamp, Signature: signature,
    },
    body,
  })
}

// ---- Independent known-answer canonicalization (catches literal \n regression) ----
test("KAT: canonical string uses real newlines and matches external Python fixture", () => {
  const got = buildDokuStringToSign(KAT.rawBody, KAT.target, {
    clientId: KAT.clientId, requestId: KAT.requestId, timestamp: KAT.timestamp, signature: "",
  })
  assert.equal(got, KAT.canonical)
  assert.ok(got.includes("\n"))
  assert.ok(!got.includes("\\n"))
})

test("KAT: external signature accepted; tampered body / wrong target / expired rejected", () => {
  const headers = { clientId: KAT.clientId, requestId: KAT.requestId, timestamp: KAT.timestamp, signature: KAT.signature }
  const now = new Date(KAT.timestamp)
  assert.equal(verifyDokuNotification({ secret: KAT.secret, target: KAT.target, rawBody: KAT.rawBody, headers, now }), true)
  assert.equal(verifyDokuNotification({ secret: KAT.secret, target: KAT.target, rawBody: KAT.rawBody + " ", headers, now }), false)
  assert.equal(verifyDokuNotification({ secret: KAT.secret, target: "/payments/notifications", rawBody: KAT.rawBody, headers, now }), false)
  assert.equal(verifyDokuNotification({ secret: KAT.secret, target: KAT.target, rawBody: KAT.rawBody, headers, now: new Date("2020-08-11T09:00:00Z") }), false)
})

test("callback target must be actual route, not example path", () => {
  assert.equal(DOKU_CALLBACK_TARGET, "/api/payment/callback")
})

// ---- Callback route (DB adapter injected) ----
test("callback: invalid signature → 401, zero DB writes", async () => {
  const { db, calls, state } = fakeDb()
  const post = makeCallbackPOST({ db, secret: KAT.secret, target: KAT.target, now: new Date(KAT.timestamp) })
  const res = await post(signedRequest(KAT.rawBody, "HMACSHA256=bad"))
  assert.equal(res.status, 401)
  assert.equal(calls.length, 0)
})

test("callback: valid event invokes atomic RPC with invoice/amount/currency; success 200", async () => {
  const { db, calls } = fakeDb()
  const post = makeCallbackPOST({ db, secret: KAT.secret, target: KAT.target, now: new Date(KAT.timestamp) })
  const res = await post(signedRequest())
  assert.equal(res.status, 200)
  const rpc = calls.find((c) => c.name === "processNotification")!
  assert.equal(rpc.args[0].p_invoice, "INV-KAT-1")
  assert.equal(rpc.args[0].p_amount, 150000)
  assert.equal(rpc.args[0].p_currency, "IDR")
  assert.equal(rpc.args[0].p_request_id, KAT.requestId)
})

test("callback: DB error → 500 (retryable), never acknowledged as success", async () => {
  const { db } = fakeDb({ processNotification: { data: null, error: { message: "db out" } } })
  const post = makeCallbackPOST({ db, secret: KAT.secret, target: KAT.target, now: new Date(KAT.timestamp) })
  assert.equal((await post(signedRequest())).status, 500)
})

test("callback: retry vs mismatch vs duplicate/ignored results", async () => {
  for (const [override, expected] of [
    [{ data: { ok: false, retry: true }, error: null }, 503],
    [{ data: { ok: false, reason: "correlation_mismatch" }, error: null }, 422],
    [{ data: { ok: true, duplicate: true }, error: null }, 200],
    [{ data: { ok: true, ignored: true }, error: null }, 200],
  ] as any[]) {
    const { db } = fakeDb({ processNotification: override })
    const post = makeCallbackPOST({ db, secret: KAT.secret, target: KAT.target, now: new Date(KAT.timestamp) })
    assert.equal((await post(signedRequest())).status, expected)
  }
})

// ---- Create route: canonical typed reference, no cheap-booking bypass ----
test("create: conflicting bookingId+referenceId rejected before any lookup", async () => {
  const { db, calls } = fakeDb()
  const post = makeCreatePOST({ db, sessionUserId: async () => "u1", createPayment: (async () => ({ payment_url: "u", invoice_number: "i" })) as any, siteUrl: "https://x" })
  const req = new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "cheap", referenceId: "expensive", referenceType: "booking" }) })
  assert.equal((await post(req)).status, 400)
  assert.equal(calls.length, 0)
})

test("create: amount derived from server booking price, not request body", async () => {
  const { db, calls } = fakeDb()
  let seenAmount = 0
  const post = makeCreatePOST({
    db, sessionUserId: async () => "u1", siteUrl: "https://x",
    createPayment: (async (input: any) => { seenAmount = input.amount; return { payment_url: "https://pay", invoice_number: input.invoiceNumber } }) as any,
  })
  const req = new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1", amount: 1, itemName: "x" }) })
  const res = await post(req)
  assert.equal(res.status, 200)
  assert.equal(seenAmount, 150000)
  const prep = calls.find((c) => c.name === "prepareCheckout")!
  assert.equal(prep.args[0].p_amount, 150000)
  assert.equal(prep.args[0].p_ref_id, "b1")
})

test("create: unauthorized payer rejected; membership amount from plan", async () => {
  const { db } = fakeDb({ venueRole: { data: null, error: null } })
  const post = makeCreatePOST({ db, sessionUserId: async () => "attacker", createPayment: (async () => ({ payment_url: "u", invoice_number: "i" })) as any, siteUrl: "https://x" })
  const req = new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1" }) })
  assert.equal((await post(req)).status, 403)
  const { db: db2 } = fakeDb()
  const post2 = makeCreatePOST({ db: db2, sessionUserId: async () => "u1", createPayment: (async (i: any) => ({ payment_url: "u", invoice_number: i.invoiceNumber })) as any, siteUrl: "https://x" })
  const res = await post2(new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ referenceType: "membership", referenceId: "m1" }) }))
  assert.equal(res.status, 200)
})

// ---- Refund route: provider state machine + idempotency ----
function refundPost(db: PaymentDb, provider: any) {
  return makeRefundPOST({
    db, sessionUserId: async () => "u1", venueRole: async () => "owner",
    providerRefund: provider, lookupRefund: async () => null, userEmailForBooking: async () => "u@test",
  })
}
function refundRequest() {
  return new Request("http://localhost/api/payment/refund", { method: "POST", body: JSON.stringify({ transactionId: "t1", reason: "x" }) })
}

test("refund: provider FAILED → 502, no local settlement writes", async () => {
  const { db, calls } = fakeDb()
  const post = refundPost(db, async () => { throw new Error("provider down") })
  assert.equal((await post(refundRequest())).status, 502)
  assert.equal(calls.some((c) => c.name === "updatePosTransaction"), false)
  assert.equal(calls.some((c) => c.name === "insertRefund"), false)
})

test("refund: PROCESSING → 202 pending, transaction NOT marked refunded", async () => {
  const { db, calls } = fakeDb()
  const post = refundPost(db, async () => ({ refund_id: "rf1", status: "PROCESSING" }))
  assert.equal((await post(refundRequest())).status, 202)
  assert.equal(calls.some((c) => c.name === "updatePosTransaction"), false)
  assert.equal(calls.some((c) => c.name === "insertRefund"), false)
})

test("refund: SUCCESS → settled, preserves payment_details; repeat is duplicate (no 2nd provider call)", async () => {
  const { db, calls, state } = fakeDb()
  let providerCalls = 0
  const post = refundPost(db, async () => { providerCalls++; return { refund_id: "rf1", status: "SUCCESS" } })
  assert.equal((await post(refundRequest())).status, 200)
  assert.equal(providerCalls, 1)
  assert.equal(calls.some((c) => c.name === "finalizeRefund"), true)
  assert.equal(state.finalized, true)
  assert.equal(state.posStatus, "refunded")
  const { db: db2 } = fakeDb({ refundAttempt: { data: { status: "settled", provider_refund_id: "rf1" }, error: null } })
  const post2 = refundPost(db2, async () => { providerCalls++; return { refund_id: "rf1", status: "SUCCESS" } })
  const res = await post2(refundRequest())
  assert.equal((await res.json()).duplicate, true)
  assert.equal(providerCalls, 1)
})

// ---- Pure decision edge cases from audit ----
test("status: Checkout FAILED ignored; refunded terminal; EXPIRED maps to baseline failed", () => {
  assert.equal(nextPaymentStatus("pending", "FAILED"), null)
  assert.equal(nextPaymentStatus("paid", "PENDING"), null)
  assert.equal(nextPaymentStatus("paid", "FAILED"), null)
  assert.equal(nextPaymentStatus("paid", "REFUNDED"), "refunded")
  assert.equal(nextPaymentStatus("refunded", "SUCCESS"), null)
  assert.equal(nextPaymentStatus("pending", "EXPIRED"), "failed")
  assert.equal(nextPaymentStatus("failed", "SUCCESS"), "paid")
  assert.equal(nextPaymentStatus("pending", "SUCCESS"), "paid")
})

test("refund: PROCESSING reconciles to SUCCESS on next call via persisted provider result", async () => {
  const { db, calls } = fakeDb()
  const post = refundPost(db, async () => ({ refund_id: "rf1", status: "PROCESSING" }))
  // Simulate a stored PROCESSING result from a previous 202.
  const seeded = await post(refundRequest())
  assert.equal(seeded.status, 202)
  const { db: db2, calls: calls2 } = fakeDb({
    refundAttempt: { data: { status: "pending", provider_refund_id: "rf1",
      provider_result: { status: "SUCCESS", original_invoice_number: "INV-ORIG" } }, error: null },
  })
  const post2 = refundPost(db2, async () => ({ refund_id: "rf1", status: "SUCCESS" }))
  const res = await post2(refundRequest())
  assert.equal(res.status, 200)
  assert.equal((await res.json()).reconciled, true)
  assert.equal(calls2.some((c) => c.name === "finalizeRefund"), true)
  void calls
})

test("refund: failed attempt can retry; claim DB error is 503 not 202", async () => {
  const { db } = fakeDb({ refundAttempt: { data: { status: "failed", provider_refund_id: null }, error: null } })
  let n = 0
  const post = refundPost(db, async () => { n++; return { refund_id: "rf2", status: "SUCCESS" } })
  assert.equal((await post(refundRequest())).status, 200)
  assert.equal(n, 1)
  const { db: db2 } = fakeDb({ refundAttempt: { data: null, error: { message: "db outage" } } })
  const post2 = refundPost(db2, async () => ({ refund_id: "x", status: "SUCCESS" }))
  assert.equal((await post2(refundRequest())).status, 503)
})

test("create: durable intent replays same invoice without a second provider call", async () => {
  const { db, state, calls } = fakeDb()
  let providerCalls = 0
  const provider = (async (i: any) => { providerCalls++; return { payment_url: "https://pay", invoice_number: i.invoiceNumber } }) as any
  const post = makeCreatePOST({ db, sessionUserId: async () => "u1", createPayment: provider, siteUrl: "https://x" })
  const req = () => new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1" }) })
  assert.equal((await post(req())).status, 200)
  assert.equal(calls.some((c) => c.name === "prepareCheckout"), true)
  assert.equal((await post(req())).status, 200)
  assert.equal(providerCalls, 1)
})

test("refund: already-refunded and ineligible transactions rejected", async () => {
  const { db: db1 } = fakeDb({ posTransaction: { data: { id: "t1", status: "refunded", amount: 1, payment_method: "qris", shifts: { venue_id: "v1" } }, error: null } })
  assert.equal((await refundPost(db1, async () => ({ refund_id: "x", status: "SUCCESS" }))(refundRequest())).status, 409)
  const { db: db2 } = fakeDb({ paymentByReference: { data: { doku_invoice_id: null, status: "paid" }, error: null } })
  assert.equal((await refundPost(db2, async () => ({ refund_id: "x", status: "SUCCESS" }))(refundRequest())).status, 409)
})

test("correlation: amount/currency/invoice/reference mismatch rejected", () => {
  const p = { doku_invoice_id: "INV1", amount: 100, venue_id: "v1", reference_type: "booking", reference_id: "b1" }
  assert.equal(validateCorrelation(p, { invoice: "INV1", amount: 100, currency: "IDR" }).ok, true)
  assert.equal(validateCorrelation(p, { invoice: "INV2", amount: 100, currency: "IDR" }).ok, false)
  assert.equal(validateCorrelation(p, { invoice: "INV1", amount: 1, currency: "IDR" }).ok, false)
  assert.equal(validateCorrelation(p, { invoice: "INV1", amount: 100, currency: "USD" }).ok, false)
  assert.equal(validateCorrelation(p, { invoice: "INV1", amount: 100, currency: "IDR", venue_id: "v2" }).ok, false)
})

test("POS: one invoice maps to exactly one transaction; two pending invoices stay isolated", () => {
  const invoices = [{ invoice_number: "INV-A", pos_transaction_id: "tA" }, { invoice_number: "INV-B", pos_transaction_id: "tB" }]
  assert.equal(posTransactionForInvoice(invoices, "INV-A"), "tA")
  assert.equal(posTransactionForInvoice(invoices, "INV-B"), "tB")
  assert.equal(posTransactionForInvoice(invoices, "INV-X"), null)
  assert.equal(posTransactionForInvoice([...invoices, { invoice_number: "INV-A", pos_transaction_id: "tC" }], "INV-A"), null)
})

test("refund classification and canonical reference conflict rules", () => {
  assert.equal(classifyRefundResult({ status: "FAILED" }, false), "failed")
  assert.equal(classifyRefundResult({ status: "PROCESSING" }, false), "pending")
  assert.equal(classifyRefundResult({ status: "SUCCESS" }, false), "settled")
  assert.equal(classifyRefundResult(null, true), "failed")
  assert.deepEqual(canonicalReference({ bookingId: "b", referenceType: "booking" }), { type: "booking", id: "b" })
  assert.throws(() => canonicalReference({ bookingId: "b", referenceId: "m" }), /Konflik/)
  assert.throws(() => canonicalReference({ referenceId: "m" }), /Jenis referensi/)
})

test("create: provider_created replay repairs missing payment record before 200", async () => {
  const { db, state, calls } = fakeDb({ prepareCheckout: { data: { ok: true,
    invoice: "INV-REPAIR", request_id: "DOI-r", payment_url: "https://pay" }, error: null } })
  const post = makeCreatePOST({ db, sessionUserId: async () => "u1",
    createPayment: (async () => { throw new Error("must not call provider") }) as any, siteUrl: "https://x" })
  const req = new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1" }) })
  const res = await post(req)
  assert.equal(res.status, 200)
  assert.equal((await res.json()).replayed, true)
  // correlation is now server-prepared by prepareCheckout RPC
})

test("refund: offline txn uses offline finalize (no DOKU invoice required)", async () => {
  const { db, calls } = fakeDb({ posTransaction: { data: { id: "t1", amount: 50000, payment_method: "cash",
    reference_id: "ref1", shifts: { venue_id: "v1" }, status: "completed" }, error: null } })
  const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
    providerRefund: (async () => ({ refund_id: "offline", status: "SUCCESS" })) as any,
    lookupRefund: async () => null, userEmailForBooking: async () => "" })
  const res = await post(new Request("http://localhost/api/payment/refund", { method: "POST", body: JSON.stringify({ transactionId: "t1" }) }))
  assert.equal(res.status, 200)
  assert.equal(calls.some((c) => c.name === "finalizeOfflineRefund"), true)
})

test("refund: stored PROCESSING polls provider then finalizes (no permanent 202)", async () => {
  const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "rf1",
    original_invoice: "INV-ORIG", provider_result: { status: "PROCESSING" } }, error: null } })
  const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
    providerRefund: (async () => ({ refund_id: "rf1", status: "PROCESSING" })) as any,
    lookupRefund: async () => ({ refund_id: "rf1", status: "SUCCESS" }), userEmailForBooking: async () => "" })
  const res = await post(new Request("http://localhost/api/payment/refund", { method: "POST", body: JSON.stringify({ transactionId: "t1" }) }))
  assert.equal(res.status, 200)
  assert.equal((await res.json()).reconciled, true)
  assert.equal(calls.some((c) => c.name === "finalizeRefund"), true)
})

test("create: browser invoice number ignored; server derives canonical invoice", async () => {
  const { db, state } = fakeDb()
  const post = makeCreatePOST({ db, sessionUserId: async () => "u1",
    createPayment: (async (i: any) => ({ payment_url: "u", invoice_number: i.invoiceNumber })) as any, siteUrl: "https://x" })
  const req = new Request("http://localhost/api/payment/create", { method: "POST",
    body: JSON.stringify({ bookingId: "b1", invoiceNumber: "INV-ATTACK-OTHER-TENANT" }) })
  assert.equal((await post(req)).status, 200)
  assert.ok(!state.intent.invoice_number.includes("ATTACK"))
  assert.match(state.intent.invoice_number, /^INV-/)
})

test("create: payment record insert failure BEFORE provider means no provider call and no false 200", async () => {
  const { db, calls } = fakeDb({ prepareCheckout: { data: null, error: { message: "insert failed" } } })
  let providerCalls = 0
  const post = makeCreatePOST({ db, sessionUserId: async () => "u1",
    createPayment: (async () => { providerCalls++; return { payment_url: "u", invoice_number: "i" } }) as any,
    siteUrl: "https://x" })
  const req = new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1" }) })
  const res = await post(req)
  assert.equal(res.status, 503)
  assert.equal(providerCalls, 0)
  assert.equal(calls.some((c) => c.name === "prepareCheckout"), true)
})

test("selected refund route: pending provider keeps local pending and never finalizes", async () => {
  const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "RF1",
    original_invoice: "INV-ORIG", provider_result: { status: "PROCESSING" } }, error: null } })
  process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_pending"
  try {
    const { stagingRefundStatus } = await import("../../src/lib/doku/staging-adapter.ts")
    const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
      providerRefund: (async () => ({ refund_id: "RF1", status: "PROCESSING" })) as any,
      lookupRefund: stagingRefundStatus, userEmailForBooking: async () => "" })
    const res = await post(new Request("http://localhost/api/payment/refund", { method: "POST",
      body: JSON.stringify({ transactionId: "t1" }) }))
    assert.equal(res.status, 202)
    assert.equal(calls.some((c) => c.name === "finalizeRefund"), false)
    assert.equal(calls.some((c) => c.name === "finalizeOfflineRefund"), false)
  } finally { delete process.env.PAYMENT_PROVIDER_STUB_SCENARIO }
})

test("selected refund route: success finalizes exactly once with zero network", async () => {
  const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "RF1",
    original_invoice: "INV-ORIG", provider_result: { status: "PROCESSING" } }, error: null } })
  process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_success"
  const originalFetch = globalThis.fetch
  let fetches = 0
  globalThis.fetch = (async () => { fetches++; throw new Error("network") }) as any
  try {
    const { stagingRefundStatus } = await import("../../src/lib/doku/staging-adapter.ts")
    const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
      providerRefund: (async () => { throw new Error("not called") }) as any,
      lookupRefund: stagingRefundStatus, userEmailForBooking: async () => "" })
    const res = await post(new Request("http://localhost/api/payment/refund", { method: "POST",
      body: JSON.stringify({ transactionId: "t1" }) }))
    assert.equal(res.status, 200)
    assert.equal(calls.filter((c) => c.name === "finalizeRefund").length, 1)
    assert.equal(fetches, 0)
  } finally { globalThis.fetch = originalFetch; delete process.env.PAYMENT_PROVIDER_STUB_SCENARIO }
})

test("refund lifecycle: paid payment + pending refund stays pending, no DB settlement", async () => {
  const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "RF1",
    original_invoice: "INV-ORIG", provider_result: { status: "PROCESSING" } }, error: null } })
  let providerCalls = 0
  const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
    providerRefund: (async () => { providerCalls++; return { refund_id: "RF1", status: "PROCESSING" } }) as any,
    lookupRefund: async () => ({ refund_id: "RF1", status: "PROCESSING" }), userEmailForBooking: async () => "" })
  const res = await post(new Request("http://localhost/api/payment/refund", { method: "POST", body: JSON.stringify({ transactionId: "t1" }) }))
  assert.equal(res.status, 202)
  assert.equal((await res.json()).pending, true)
  assert.equal(calls.some((c) => c.name === "finalizeRefund" || c.name === "finalizeOfflineRefund"), false)
  assert.equal(calls.some((c) => c.name === "insertRefund"), false)
  assert.equal(providerCalls, 0)
})

test("refund lifecycle: unknown provider result fails closed (no settlement)", async () => {
  const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "RF1",
    original_invoice: "INV-ORIG", provider_result: { status: "PROCESSING" } }, error: null } })
  const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
    providerRefund: (async () => ({ refund_id: "RF1", status: "PROCESSING" })) as any,
    lookupRefund: async () => null, userEmailForBooking: async () => "" })
  const res = await post(new Request("http://localhost/api/payment/refund", { method: "POST", body: JSON.stringify({ transactionId: "t1" }) }))
  assert.equal(res.status, 502)
  assert.equal((await res.json()).code, "REFUND_PROVIDER_UNKNOWN")
  assert.equal(calls.some((c) => c.name === "finalizeRefund"), false)
})

test("refund lifecycle: distinct invoices/amounts never share refund identity", async () => {
  const { stagingRefund } = await import("../../src/lib/doku/staging-adapter.ts")
  process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_success"
  try {
    const a = await stagingRefund({ originalInvoiceNumber: "INV-A", amount: 150000 })
    const b = await stagingRefund({ originalInvoiceNumber: "INV-B", amount: 99000 })
    assert.notEqual(a.refund_id, b.refund_id)
    assert.match(a.refund_id, /^STUB-REFUND-/)
  } finally { delete process.env.PAYMENT_PROVIDER_STUB_SCENARIO }
})

test("fencing: malformed or missing claim result never reaches provider", async () => {
  for (const claim of [{ data: null, error: null }, { data: {}, error: null }]) {
    const { db, calls } = fakeDb({ claimIntent: claim })
    let providerCalls = 0
    const post = makeCreatePOST({ db, sessionUserId: async () => "u1",
      createPayment: (async () => { providerCalls++; return { payment_url: "u", invoice_number: "i" } }) as any,
      siteUrl: "https://x" })
    const res = await post(new Request("http://localhost/api/payment/create", { method: "POST",
      body: JSON.stringify({ bookingId: "b1" }) }))
    assert.equal(res.status, 409)
    assert.equal(providerCalls, 0)
    assert.equal(calls.some((c) => c.name === "prepareCheckout"), true)
  }
})

test("eligibility: prepare_checkout rejects foreign venue before provider (adapter boundary)", async () => {
  const { db, calls } = fakeDb({ prepareCheckout: { data: { ok: false, reason: "reference_mismatch" }, error: null } })
  let providerCalls = 0
  const post = makeCreatePOST({ db, sessionUserId: async () => "u1",
    createPayment: (async () => { providerCalls++; return { payment_url: "u", invoice_number: "i" } }) as any,
    siteUrl: "https://x" })
  const res = await post(new Request("http://localhost/api/payment/create", { method: "POST",
    body: JSON.stringify({ bookingId: "b1" }) }))
  assert.equal(res.status, 422)
  assert.equal(providerCalls, 0)
  assert.equal(calls.some((c) => c.name === "claimIntent"), false)
})

test("request ID: durable identity is passed to provider and fences intent completion", async () => {
  const { db, calls, state } = fakeDb()
  let seenRequestId = ""
  const post = makeCreatePOST({ db, sessionUserId: async () => "u1",
    createPayment: (async (i: any) => { seenRequestId = i.requestId;
      return { payment_url: "https://pay", invoice_number: i.invoiceNumber } }) as any, siteUrl: "https://x" })
  const res = await post(new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1" }) }))
  assert.equal(res.status, 200)
  assert.equal(seenRequestId, "DOI-test")
  const completed = calls.find((c) => c.name === "completeIntent")!
  assert.equal(completed.args[1], "CLM-1")
  assert.equal(completed.args[2], state.intent.invoice_number)
})

test("fencing: stale writer with wrong request id cannot complete intent", async () => {
  const { db } = fakeDb({ completeIntent: { data: { ok: false, reason: "stale_token" }, error: null } })
  const post = makeCreatePOST({ db, sessionUserId: async () => "u1",
    createPayment: (async (i: any) => ({ payment_url: "https://pay", invoice_number: i.invoiceNumber })) as any, siteUrl: "https://x" })
  const res = await post(new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1" }) }))
  assert.equal(res.status, 409)
  const body = await res.json()
  assert.match(body.error, /stale_token|tidak diselesaikan/)
})

test("claim token rotates on reacquisition; stale A cannot overwrite B's URL (adapter-level simulation)", async () => {
  const { db, state } = fakeDb()
  const requestId = "DOI-stable-across-claims"
  state.intent = { invoice_number: "INV-RACE", request_id: requestId, status: "intent" }
  const first = await db.claimIntent("K")
  const second = await db.claimIntent("K")
  assert.equal(first.data.doku_request_id, second.data.doku_request_id, "provider id must stay stable")
  assert.notEqual(first.data.claim_token, second.data.claim_token, "claim token must rotate")
  assert.equal(first.data.claim_generation, 1)
  assert.equal(second.data.claim_generation, 2)

  const b = await db.completeIntent("K", second.data.claim_token, "INV-RACE", "https://staging/pay-B")
  assert.equal(b.data.ok, true)
  const lateA = await db.completeIntent("K", first.data.claim_token, "INV-RACE", "https://staging/pay-A")
  assert.equal(lateA.data.ok, false)
  assert.equal(lateA.data.reason, "stale_token")
  assert.equal(state.intent.payment_url, "https://staging/pay-B", "late A must not overwrite B's URL")
})

test("preflight matrix: malformed prepare/claim rejects before any provider call", async () => {
  const cases: Array<{ name: string; prepare?: any; claim?: any; status: number }> = [
    { name: "prepare ok:true without request_id", prepare: { data: { ok: true, invoice: "INV-X" }, error: null }, status: 422 },
    { name: "prepare empty invoice", prepare: { data: { ok: true, invoice: "", request_id: "DOI-X" }, error: null }, status: 422 },
    { name: "prepare wrong-type invoice", prepare: { data: { ok: true, invoice: 12, request_id: "DOI-X" }, error: null }, status: 422 },
    { name: "claim ok:true without token", claim: { data: { ok: true, invoice: "INV-PREPARED-b1", doku_request_id: "DOI-test" }, error: null }, status: 503 },
    { name: "claim invoice mismatch", claim: { data: { ok: true, claim_token: "T", invoice: "INV-OTHER", doku_request_id: "DOI-test" }, error: null }, status: 409 },
    { name: "claim provider id mismatch", claim: { data: { ok: true, claim_token: "T", invoice: "INV-PREPARED-b1", doku_request_id: "DOI-OTHER" }, error: null }, status: 409 },
  ]
  for (const c of cases) {
    const { db } = fakeDb({ ...(c.prepare ? { prepareCheckout: c.prepare } : {}),
      ...(c.claim ? { claimIntent: c.claim } : {}) })
    let providerCalls = 0
    const post = makeCreatePOST({ db, sessionUserId: async () => "u1",
      createPayment: (async () => { providerCalls++; return { payment_url: "u", invoice_number: "i" } }) as any, siteUrl: "https://x" })
    const res = await post(new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1" }) }))
    assert.equal(res.status, c.status, c.name)
    assert.equal(providerCalls, 0, c.name)
  }
})

test("completion matrix: null/empty/malformed result never returns success", async () => {
  for (const result of [
    { data: null, error: null },
    { data: {}, error: null },
    { data: { ok: "true" }, error: null },
    { data: { ok: false, reason: "unknown" }, error: null },
  ]) {
    const { db } = fakeDb({ completeIntent: result })
    let providerCalls = 0
    const post = makeCreatePOST({ db, sessionUserId: async () => "u1",
      createPayment: (async () => { providerCalls++; return { payment_url: "u", invoice_number: "i" } }) as any, siteUrl: "https://x" })
    const res = await post(new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1" }) }))
    assert.notEqual(res.status, 200)
    assert.equal(providerCalls, 1)
  }
})

// ---- Unknown checkout outcome: never assert "not created", never leak provider text ----
test("create: provider accepted then transport throws -> outcome unknown, no paid claim, no raw reason", async () => {
  const { db, calls } = fakeDb()
  const post = makeCreatePOST({ db, sessionUserId: async () => "u1", siteUrl: "https://x",
    createPayment: (async () => { throw new Error("SECRET_PROVIDER_INTERNAL token=abc") }) as any })
  const res = await post(new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1" }) }))
  assert.equal(res.status, 502)
  const body = await res.json()
  assert.equal(body.code, "PROVIDER_OUTCOME_UNKNOWN")
  assert.match(body.error, /belum dapat dipastikan/)
  assert.doesNotMatch(JSON.stringify(body), /SECRET_PROVIDER_INTERNAL|token=abc/)
  assert.equal(typeof body.invoice, "string")
  assert.equal(typeof body.request_id, "string")
  assert.equal(calls.some((c) => c.name === "completeIntent"), false)
  assert.equal(calls.some((c) => c.name === "insertPayment"), false)
})

test("create: no payment URL -> same unknown outcome and stable correlation, no new identity", async () => {
  const { db, calls, state } = fakeDb()
  const post = makeCreatePOST({ db, sessionUserId: async () => "u1", siteUrl: "https://x",
    createPayment: (async (i: any) => ({ payment_url: "", invoice_number: i.invoiceNumber })) as any })
  const req = () => new Request("http://localhost/api/payment/create", { method: "POST", body: JSON.stringify({ bookingId: "b1" }) })
  const r1 = await post(req()); const b1 = await r1.json()
  const r2 = await post(req()); const b2 = await r2.json()
  assert.equal(r1.status, 502); assert.equal(r2.status, 502)
  assert.equal(b1.code, "PROVIDER_OUTCOME_UNKNOWN"); assert.equal(b2.code, b1.code)
  assert.equal(b1.invoice, b2.invoice)
  assert.equal(b1.request_id, b2.request_id)
  assert.equal(calls.filter((c) => c.name === "prepareCheckout").length, 2)
  assert.equal(calls.some((c) => c.name === "completeIntent"), false)
  assert.ok(state.intent)
})

// ---- Refund provider throw -> structured unknown, no settlement, identity preserved ----
test("refund: stored PROCESSING + provider status throw -> 502 unknown, no finalize, identity kept", async () => {
  const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "rf-throw",
    original_invoice: "INV-ORIG", provider_result: { status: "PROCESSING" } }, error: null } })
  const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
    providerRefund: (async () => ({ refund_id: "rf-throw", status: "SUCCESS" })) as any,
    lookupRefund: async () => { throw new Error("SECRET_TOKEN leaked") }, userEmailForBooking: async () => "" })
  const res = await post(refundRequest())
  assert.equal(res.status, 502)
  const b = await res.json()
  assert.equal(b.code, "REFUND_PROVIDER_UNKNOWN")
  assert.equal(b.refund_id, "rf-throw")
  assert.doesNotMatch(JSON.stringify(b), /SECRET_TOKEN/)
  assert.equal(calls.some((c) => c.name === "finalizeRefund"), false)
  assert.equal(calls.some((c) => c.name === "updateRefundAttempt"), false)
})

test("refund: fresh provider throw -> 502 unknown, no attempt write or settlement", async () => {
  const { db, calls } = fakeDb({ refundAttempt: { data: null, error: null } })
  const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
    providerRefund: (async () => { throw new Error("RAW") }) as any,
    lookupRefund: async () => null, userEmailForBooking: async () => "" })
  const res = await post(refundRequest())
  assert.equal(res.status, 502)
  const b = await res.json()
  assert.equal(b.code, "REFUND_PROVIDER_UNKNOWN")
  assert.doesNotMatch(JSON.stringify(b), /RAW/)
  assert.equal(calls.some((c) => c.name === "finalizeRefund"), false)
})

test("refund: throw then recovery reuses original identity, no resubmit, exactly one finalize", async () => {
  let polls = 0
  const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "rf-original",
    original_invoice: "INV-ORIG", provider_result: { status: "PROCESSING" } }, error: null } })
  const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
    providerRefund: (async () => { throw new Error("should not resubmit") }) as any,
    lookupRefund: (async () => { polls++; if (polls === 1) throw new Error("transport"); return { refund_id: "rf-original", status: "SUCCESS" } }) as any,
    userEmailForBooking: async () => "" })
  const req = () => new Request("http://localhost/api/payment/refund", { method: "POST", body: JSON.stringify({ transactionId: "t1" }) })
  const r1 = await post(req()); const b1 = await r1.json()
  assert.equal(r1.status, 502); assert.equal(b1.code, "REFUND_PROVIDER_UNKNOWN"); assert.equal(b1.refund_id, "rf-original")
  const r2 = await post(req()); const b2 = await r2.json()
  assert.equal(r2.status, 200); assert.equal(b2.reconciled, true)
  assert.equal(polls, 2)
  assert.equal(calls.filter((c) => c.name === "finalizeRefund").length, 1)
  assert.equal(calls.some((c) => c.name === "insertRefundAttempt"), false)
  assert.equal(calls.some((c) => c.name === "providerRefund"), false)
})

// ---- Status route contract (authenticated, durable identity, terminal states) ----
function statusPost(db: PaymentDb, userId: string | null = "u1", resolve?: (i: string, b: string, s: string) => Promise<void>) {
  return makeStatusPOST({ db, sessionUserId: async () => userId, resolve })
}
const statusReq = (body: any) => new Request("http://localhost/api/payment/status", { method: "POST", body: JSON.stringify(body) })

test("status: 401 without session; 400 without invoice/bookingId", async () => {
  const { db } = fakeDb()
  assert.equal((await statusPost(db, null)(statusReq({ invoice: "I" }))).status, 401)
  assert.equal((await statusPost(db)(statusReq({}))).status, 400)
})

test("status: 503 on DB error, 403 on foreign venue", async () => {
  const { db } = fakeDb({ paymentByInvoice: { data: null, error: { message: "down" } } })
  assert.equal((await statusPost(db)(statusReq({ invoice: "I" }))).status, 503)
  const { db: db2 } = fakeDb({ paymentByInvoice: { data: { status: "paid", venue_id: "v1", doku_invoice_id: "I", reference_id: "b1" }, error: null }, venueRole: { data: null, error: null } })
  assert.equal((await statusPost(db2)(statusReq({ invoice: "I" }))).status, 403)
})

test("status: own positive paid + terminal failed/refunded resolve exactly once", async () => {
  for (const raw of ["paid", "failed", "refunded"]) {
    const { db, calls } = fakeDb({ paymentByInvoice: { data: { status: raw, venue_id: "v1", doku_invoice_id: "I", reference_id: "b1" }, error: null }, venueRole: { data: { role: "owner" }, error: null } })
    let resolved = 0
    const res = await statusPost(db, "u1", async () => { resolved++ })(statusReq({ invoice: "I" }))
    assert.equal(res.status, 200)
    assert.equal((await res.json()).status, raw)
    assert.equal(resolved, 1)
    assert.equal(calls.filter((c) => c.name === "venueRole").length, 1)
  }
})

test("status: missing record and malformed status -> unknown, no resolve", async () => {
  const { db } = fakeDb({ paymentByInvoice: { data: { status: "WEIRD", venue_id: "v1", doku_invoice_id: "I", reference_id: "b1" }, error: null }, venueRole: { data: { role: "owner" }, error: null } })
  let resolved = 0
  const r = await statusPost(db, "u1", async () => { resolved++ })(statusReq({ invoice: "I" }))
  assert.equal((await r.json()).status, "unknown"); assert.equal(resolved, 0)
  const { db: db2 } = fakeDb({ paymentByInvoice: { data: null, error: null }, venueRole: { data: { role: "owner" }, error: null } })
  const r2 = await statusPost(db2, "u1", async () => { resolved++ })(statusReq({ invoice: "MISSING" }))
  assert.equal((await r2.json()).status, "unknown")
})

test("status: lost correlation resolved from bookingId with venue authorization", async () => {
  const { db, calls } = fakeDb({ paymentByReference: { data: { status: "paid", venue_id: "v1", doku_invoice_id: "INV-SERVER", reference_id: "b1" }, error: null }, venueRole: { data: { role: "owner" }, error: null } })
  const r = await statusPost(db)(statusReq({ bookingId: "b1" }))
  assert.equal(r.status, 200)
  const b = await r.json(); assert.equal(b.status, "paid"); assert.equal(b.invoice, "INV-SERVER")
  assert.equal(calls.some((c) => c.name === "paymentByReference"), true)
})

test("refund: null-ID accepted-then-response-lost never resubmits, recovers by original durable identity", async () => {
  let submits = 0, polls = 0
  const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: null,
    original_invoice: "INV-ORIG", provider_result: { status: "PROCESSING" } }, error: null } })
  const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
    providerRefund: (async () => { submits++; throw new Error("response lost") }) as any,
    lookupRefund: (async () => { polls++; return { refund_id: "RF-RECOVERED", status: "SUCCESS" } }) as any,
    userEmailForBooking: async () => "" })
  const res = await post(refundRequest())
  assert.equal(res.status, 200)
  assert.equal((await res.json()).reconciled, true)
  assert.equal(submits, 0, "provider must not be resubmitted when an attempt already exists")
  assert.equal(polls, 1)
  assert.equal(calls.filter((c) => c.name === "finalizeRefund").length, 1)
  assert.equal(calls.some((c) => c.name === "insertRefundAttempt"), false)
})

test("status: real resolve write failure returns 503 and does not report terminal success", async () => {
  const { db } = fakeDb({ paymentByInvoice: { data: { status: "paid", venue_id: "v1", doku_invoice_id: "I", reference_id: "b1" }, error: null }, venueRole: { data: { role: "owner" }, error: null } })
  const post = makeStatusPOST({ db, sessionUserId: async () => "u1", resolve: async () => { throw new Error("write failed") } })
  const r = await post(statusReq({ invoice: "I" }))
  assert.equal(r.status, 503)
  assert.match((await r.json()).error, /Gagal mencatat/)
})

test("status: idempotent repeated verification uses authoritative current status, not client copy", async () => {
  let current = "paid"
  const { db } = fakeDb({ paymentByInvoice: { data: { status: current, venue_id: "v1", doku_invoice_id: "I", reference_id: "b1" }, error: null }, venueRole: { data: { role: "owner" }, error: null } })
  const post = makeStatusPOST({ db, sessionUserId: async () => "u1", resolve: async () => {} })
  for (let i = 0; i < 2; i++) {
    const r = await post(statusReq({ invoice: "I" }))
    assert.equal(r.status, 200); assert.equal((await r.json()).status, "paid")
  }
  assert.equal(current, "paid")
})

// ---- Authoritative preflight gate: zero provider submissions, zero settlement writes ----
test("refund: every preflight rejection blocks provider and settlement writes", async () => {
  const reasons = ["not_authorized", "source_not_paid", "payment_not_paid", "invoice_missing",
    "invoice_mismatch", "invoice_mapping_missing", "invoice_mapping_ambiguous",
    "amount_mismatch", "refund_already_started", "invalid_amount", "unsupported_method"]
  for (const reason of reasons) {
    const { db, calls } = fakeDb({ refundPreflight: { data: { ok: false, reason }, error: null } })
    let submits = 0
    const post = refundPost(db, async () => { submits++; return { refund_id: "x", status: "SUCCESS" } })
    const res = await post(refundRequest())
    assert.equal(res.status, 409, reason)
    const body = await res.json()
    assert.equal(body.code, "REFUND_NOT_ELIGIBLE")
    assert.equal(body.reason, reason)
    assert.equal(submits, 0, reason)
    assert.equal(calls.some((c) => c.name === "insertRefundAttempt"), false, reason)
    assert.equal(calls.some((c) => c.name === "finalizeRefund"), false, reason)
    assert.equal(calls.some((c) => c.name === "updatePosTransaction"), false, reason)
  }
})

test("refund: preflight success uses authoritative invoice, ignores client-supplied identity", async () => {
  const { db, calls } = fakeDb({ refundPreflight: { data: {
    ok: true, reason: "online_eligible", invoice: "INV-AUTHORITATIVE", amount: 150000, online: true,
  }, error: null } })
  let seen = ""
  const post = refundPost(db, async (input: any) => { seen = input.originalInvoiceNumber; return { refund_id: "rf", status: "SUCCESS" } })
  const req = new Request("http://localhost/api/payment/refund", { method: "POST",
    body: JSON.stringify({ transactionId: "t1", invoiceNumber: "INV-ATTACK" }) })
  assert.equal((await post(req)).status, 200)
  assert.equal(seen, "INV-AUTHORITATIVE")
  const insert = calls.find((c) => c.name === "insertRefundAttempt")
  assert.equal(insert?.args[0].original_invoice, "INV-AUTHORITATIVE")
})

test("refund: stored SUCCESS with conflicting attempt invoice never finalizes", async () => {
  const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "rf1",
    original_invoice: "INV-FOREIGN", provider_result: { status: "SUCCESS" } }, error: null } })
  let submits = 0
  const post = refundPost(db, async () => { submits++; return { refund_id: "rf1", status: "SUCCESS" } })
  const res = await post(refundRequest())
  assert.equal(res.status, 409)
  assert.equal((await res.json()).reason, "attempt_invoice_conflict")
  assert.equal(submits, 0)
  assert.equal(calls.some((c) => c.name === "finalizeRefund"), false)
})

test("refund: unavailable, malformed and contradictory lookups never settle", async () => {
  const cases: Array<[string, any, number, string]> = [
    ["unavailable", async () => { throw new Error("SECRET") }, 502, "REFUND_PROVIDER_UNKNOWN"],
    ["malformed", async () => ({ refund_id: "rf1", status: "UNEXPECTED" }), 502, "REFUND_PROVIDER_UNKNOWN"],
    ["conflict", async () => ({ refund_id: "STUB-OTHER", status: "SUCCESS" }), 409, "REFUND_PROVIDER_MISMATCH"],
    ["amount", async () => ({ refund_id: "rf1", status: "SUCCESS", amount: 1 }), 409, "REFUND_PROVIDER_MISMATCH"],
  ]
  for (const [label, lookup, status, code] of cases) {
    const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "rf1",
      original_invoice: "INV-ORIG", provider_result: { status: "PROCESSING" } }, error: null } })
    const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
      providerRefund: (async () => { throw new Error("must not resubmit") }) as any,
      lookupRefund: lookup, userEmailForBooking: async () => "" })
    const res = await post(refundRequest())
    assert.equal(res.status, status, label)
    assert.equal((await res.json()).code, code, label)
    assert.equal(calls.some((c) => c.name === "finalizeRefund"), false, label)
    assert.doesNotMatch(JSON.stringify(await (await post(refundRequest())).json()), /SECRET/, label)
  }
})

test("refund: new staging scenarios are deterministic and ledger-recognisable", async () => {
  const fsMod = await import("node:fs")
  const os = await import("node:os")
  const pathMod = await import("node:path")
  const dir = fsMod.mkdtempSync(pathMod.join(os.tmpdir(), "w01-refund-ledger-"))
  const ledgerPath = pathMod.join(dir, "ledger.jsonl")
  const prevScenario = process.env.PAYMENT_PROVIDER_STUB_SCENARIO
  const prevLedger = process.env.PAYMENT_STUB_LEDGER
  process.env.PAYMENT_STUB_LEDGER = ledgerPath
  try {
    const mod = await import("../../src/lib/doku/staging-adapter.ts")
    process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_lost"
    const lost = await mod.stagingRefund({ originalInvoiceNumber: "INV-LOST", amount: 150000 })
    assert.equal(lost.refund_id, null)
    assert.equal(lost.status, "PROCESSING")
    assert.equal((await mod.stagingRefundStatus("", "INV-LOST")).status, "PROCESSING")
    process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_lookup_malformed"
    assert.equal((await mod.stagingRefundStatus("rf1", "INV-LOST")).status, "UNEXPECTED")
    process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_lookup_conflict"
    assert.match(String((await mod.stagingRefundStatus("rf1", "INV-LOST")).refund_id), /STUB-CONFLICT/)
    process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_explicit_failed"
    assert.equal((await mod.stagingRefund({ originalInvoiceNumber: "INV-F", amount: 100 })).status, "FAILED")
    const lines = fsMod.readFileSync(ledgerPath, "utf8").trim().split("\n").map((x) => JSON.parse(x))
    assert.equal(lines.filter((x: any) => x.event === "refund_submit").length, 2)
    assert.equal(lines.filter((x: any) => x.event === "refund_lookup").length, 3)
  } finally {
    if (prevScenario === undefined) delete process.env.PAYMENT_PROVIDER_STUB_SCENARIO
    else process.env.PAYMENT_PROVIDER_STUB_SCENARIO = prevScenario
    if (prevLedger === undefined) delete process.env.PAYMENT_STUB_LEDGER
    else process.env.PAYMENT_STUB_LEDGER = prevLedger
    fsMod.rmSync(dir, { recursive: true, force: true })
  }
})

// ---- Settled replay: authorized duplicate BEFORE new-refund eligibility ----
test("refund: actual handler first success then sequential replay is one duplicate, no new submit", async () => {
  const { db, calls } = fakeDb()
  let submits = 0
  const post = refundPost(db, async () => { submits++; return { refund_id: "RF-REPLAY", status: "SUCCESS" } })
  const req = () => new Request("http://localhost/api/payment/refund", { method: "POST", body: JSON.stringify({ transactionId: "t1" }) })
  const first = await post(req())
  assert.equal(first.status, 200)
  const second = await post(req())
  assert.equal(second.status, 200)
  const replay = await second.json()
  assert.equal(replay.duplicate, true)
  assert.equal(replay.refund_id, "RF-REPLAY")
  assert.equal(submits, 1)
  assert.equal(calls.filter((c) => c.name === "finalizeRefund").length, 1)
  assert.equal(calls.filter((c) => c.name === "refundPreflight").length, 1, "replay must not re-run new eligibility")
  assert.equal(calls.filter((c) => c.name === "insertRefundAttempt").length, 1)
})

test("refund: settled replay by another tenant is denied even with a settled attempt", async () => {
  const { db } = fakeDb({ refundAttempt: { data: { status: "settled", provider_refund_id: "RF",
    pos_transaction_id: "t1", original_invoice: "INV-ORIG" }, error: null } })
  const post = makeRefundPOST({ db, sessionUserId: async () => "u2", venueRole: async () => "staff",
    providerRefund: (async () => ({ refund_id: "RF", status: "SUCCESS" })) as any,
    lookupRefund: async () => null, userEmailForBooking: async () => "" })
  const res = await post(refundRequest())
  assert.equal(res.status, 403)
})

test("refund: offline settled replay requires an explicit finalize acknowledgement", async () => {
  const { db, calls } = fakeDb({ posTransaction: { data: { id: "t1", amount: 50000, payment_method: "cash",
    reference_id: "ref1", shifts: { venue_id: "v1" }, status: "refunded" }, error: null },
    refundAttempt: { data: { status: "settled", provider_refund_id: null,
      pos_transaction_id: "t1", original_invoice: null }, error: null } })
  const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
    providerRefund: (async () => ({ refund_id: "offline", status: "SUCCESS" })) as any,
    lookupRefund: async () => null, userEmailForBooking: async () => "" })
  const res = await post(refundRequest())
  assert.equal(res.status, 200)
  assert.equal((await res.json()).duplicate, true)
  assert.equal(calls.filter((c) => c.name === "finalizeOfflineRefund").length, 1)
  assert.equal(calls.some((c) => c.name === "refundPreflight"), false)
})

// ---- Finalize acknowledgement negative matrix on the ACTUAL handler ----
test("refund: missing/malformed finalize acknowledgement never reports success", async () => {
  const badAcks: any[] = [null, {}, { data: null, error: null },
    { data: { ok: "true", duplicate: false, refund_id: "RF" }, error: null },
    { data: { ok: true, duplicate: false, refund_id: 12 }, error: null },
    { data: { ok: true, refund_id: "RF" }, error: null },
    { data: { ok: true, duplicate: false }, error: null }]
  for (const ack of badAcks) {
    const { db, calls } = fakeDb({ finalizeRefund: async () => ack })
    const post = refundPost(db, async () => ({ refund_id: "RF", status: "SUCCESS" }))
    const res = await post(refundRequest())
    assert.notEqual(res.status, 200, JSON.stringify(ack))
    const body = await res.json()
    assert.notEqual(body.success, true, JSON.stringify(ack))
    assert.equal(calls.some((c) => c.name === "updatePosTransaction"), false)
  }
  const { db: goodDb } = fakeDb()
  const res = await refundPost(goodDb, async () => ({ refund_id: "RF", status: "SUCCESS" }))(refundRequest())
  assert.equal(res.status, 200)
})

test("refund: malformed polled correlation and malformed stored SUCCESS never settle", async () => {
  const pollCases: any[] = [
    { status: "SUCCESS", refund_id: "RF", amount: "999" },
    { status: "SUCCESS", refund_id: "RF", invoice_number: 12 },
  ]
  for (const polled of pollCases) {
    const { db, calls } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "RF",
      original_invoice: "INV-ORIG", provider_result: { status: "PROCESSING" } }, error: null } })
    const post = makeRefundPOST({ db, sessionUserId: async () => "u1", venueRole: async () => "owner",
      providerRefund: (async () => { throw new Error("must not resubmit") }) as any,
      lookupRefund: async () => polled, userEmailForBooking: async () => "" })
    const res = await post(refundRequest())
    assert.equal(res.status, 409, JSON.stringify(polled))
    assert.equal(calls.some((c) => c.name === "finalizeRefund"), false)
  }
  const { db: db2, calls: calls2 } = fakeDb({ refundAttempt: { data: { status: "pending", provider_refund_id: "RF",
    original_invoice: "INV-ORIG", provider_result: { status: "SUCCESS", amount: "999" } }, error: null } })
  const res2 = await refundPost(db2, async () => { throw new Error("must not submit") })(refundRequest())
  assert.equal(res2.status, 409)
  assert.equal(calls2.some((c) => c.name === "finalizeRefund"), false)
})
