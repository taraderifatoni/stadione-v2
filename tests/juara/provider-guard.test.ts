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
