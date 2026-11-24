import test from "node:test"
import assert from "node:assert/strict"
import { assertProviderNetworkAllowed, ProviderStubActiveError } from "../../src/lib/doku/guard.ts"
import { createDokuPayment, checkDokuStatus } from "../../src/lib/doku/client.ts"
import { createDokuRefund, checkDokuRefundStatus } from "../../src/lib/doku/refund.ts"

test("provider guard: all four exact entrypoints fail closed under stub flag", () => {
  const previous = process.env.PAYMENT_PROVIDER_STUB
  process.env.PAYMENT_PROVIDER_STUB = "1"
  try {
    for (const entry of ["checkout.create", "doku.fetchWithRetry", "refund.create", "refund.status"]) {
      assert.throws(() => assertProviderNetworkAllowed(entry), ProviderStubActiveError)
    }
  } finally {
    if (previous === undefined) delete process.env.PAYMENT_PROVIDER_STUB
    else process.env.PAYMENT_PROVIDER_STUB = previous
  }
})

test("provider guard: zero outbound fetch for all exact exports with dummy credentials", async () => {
  const prevStub = process.env.PAYMENT_PROVIDER_STUB
  const prevClient = process.env.DOKU_CLIENT_ID
  const prevSecret = process.env.DOKU_SECRET_KEY
  let fetches = 0
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => { fetches++; throw new Error("network attempted") }) as any
  process.env.PAYMENT_PROVIDER_STUB = "1"
  process.env.DOKU_CLIENT_ID = "dummy-client-id"
  process.env.DOKU_SECRET_KEY = "dummy-secret-key"
  try {
    const calls: Array<() => Promise<unknown>> = [
      () => createDokuPayment({ amount: 1000, invoiceNumber: "INV-X", customerName: "X", customerEmail: "x@t" }),
      () => checkDokuStatus("INV-X"),
      () => createDokuRefund({ originalInvoiceNumber: "INV-X", amount: 1000, reason: "x",
        customerName: "X", customerEmail: "x@t" }),
      () => checkDokuRefundStatus("RF1", "INV-X"),
    ]
    for (const call of calls) {
      await assert.rejects(call, ProviderStubActiveError)
    }
    assert.equal(fetches, 0)
  } finally {
    globalThis.fetch = originalFetch
    for (const [key, value] of [["PAYMENT_PROVIDER_STUB", prevStub],
      ["DOKU_CLIENT_ID", prevClient], ["DOKU_SECRET_KEY", prevSecret]] as const) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})

test("staging adapter: deterministic scenarios with zero network", async () => {
  const prevStub = process.env.PAYMENT_PROVIDER_STUB
  const prevScenario = process.env.PAYMENT_PROVIDER_STUB_SCENARIO
  let fetches = 0
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => { fetches++; throw new Error("network") }) as any
  process.env.PAYMENT_PROVIDER_STUB = "1"
  try {
    const { stagingCheckout, stagingStatus, stagingRefund } = await import("../../src/lib/doku/staging-adapter.ts")
    for (const [scenario, check] of [
      ["pending", async () => { assert.equal((await stagingStatus("INV-1")).status, "PENDING"); assert.equal((await stagingRefund({ originalInvoiceNumber: "INV-1", amount: 1 })).status, "PROCESSING") }],
      ["success", async () => assert.equal((await stagingStatus("INV-1")).status, "SUCCESS")],
      ["refund_success", async () => assert.equal((await stagingRefund({ originalInvoiceNumber: "INV-1", amount: 1 })).status, "SUCCESS")],
      ["failure", async () => await assert.rejects(stagingCheckout({ invoiceNumber: "INV-1", amount: 1 }))],
    ] as const) {
      process.env.PAYMENT_PROVIDER_STUB_SCENARIO = scenario
      await check()
    }
    assert.equal(fetches, 0)
  } finally {
    globalThis.fetch = originalFetch
    if (prevStub === undefined) delete process.env.PAYMENT_PROVIDER_STUB
    else process.env.PAYMENT_PROVIDER_STUB = prevStub
    if (prevScenario === undefined) delete process.env.PAYMENT_PROVIDER_STUB_SCENARIO
    else process.env.PAYMENT_PROVIDER_STUB_SCENARIO = prevScenario
  }
})

test("selector refuses stub in production without JUARA_STAGING", async () => {
  const prev = { stub: process.env.PAYMENT_PROVIDER_STUB, node: process.env.NODE_ENV, stage: process.env.JUARA_STAGING }
  process.env.PAYMENT_PROVIDER_STUB = "1"
  process.env.NODE_ENV = "production"
  delete process.env.JUARA_STAGING
  try {
    const { useStubProvider } = await import("../../src/lib/doku/selector.ts")
    assert.throws(() => useStubProvider(), /JUARA_STAGING/)
  } finally {
    process.env.PAYMENT_PROVIDER_STUB = prev.stub || ""
    process.env.NODE_ENV = prev.node || ""
    if (prev.stage) process.env.JUARA_STAGING = prev.stage
  }
})

test("stub identity is per-invoice and distinct", async () => {
  const { stagingRefund } = await import("../../src/lib/doku/staging-adapter.ts")
  process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_success"
  const a = await stagingRefund({ originalInvoiceNumber: "INV-A", amount: 1 })
  const b = await stagingRefund({ originalInvoiceNumber: "INV-B", amount: 1 })
  assert.notEqual(a.refund_id, b.refund_id)
  delete process.env.PAYMENT_PROVIDER_STUB_SCENARIO
})

test("stub lifecycle: refund_success maps status to SUCCESS for reconciliation", async () => {
  const { stagingStatus, stagingRefund } = await import("../../src/lib/doku/staging-adapter.ts")
  process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_success"
  try {
    const refund = await stagingRefund({ originalInvoiceNumber: "INV-QA", amount: 150000 })
    const status = await stagingStatus("INV-QA")
    assert.equal(refund.status, "SUCCESS")
    assert.equal(status.status, "SUCCESS")
    assert.equal(refund.refund_id, "STUB-REFUND-" + status.raw.id)
  } finally { delete process.env.PAYMENT_PROVIDER_STUB_SCENARIO }
})

test("stub lifecycle: refund_failed maps status to FAILED, not PENDING", async () => {
  const { stagingStatus } = await import("../../src/lib/doku/staging-adapter.ts")
  process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_failed"
  try { assert.equal((await stagingStatus("INV-QA")).status, "FAILED") }
  finally { delete process.env.PAYMENT_PROVIDER_STUB_SCENARIO }
})

test("refund status ignores payment-status override (no false settlement)", async () => {
  const { stagingRefundStatus } = await import("../../src/lib/doku/staging-adapter.ts")
  process.env.PAYMENT_PROVIDER_STUB_SCENARIO = "refund_pending"
  process.env.PAYMENT_PROVIDER_STUB_PAYMENT_STATUS = "SUCCESS"
  try {
    const r = await stagingRefundStatus("RF1", "INV-QA")
    assert.equal(r.status, "PROCESSING")
    assert.equal(r.refund_id, "RF1")
  } finally {
    delete process.env.PAYMENT_PROVIDER_STUB_SCENARIO
    delete process.env.PAYMENT_PROVIDER_STUB_PAYMENT_STATUS
  }
})
