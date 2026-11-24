import test from "node:test"
import assert from "node:assert/strict"
import { assertProviderNetworkAllowed, ProviderStubActiveError } from "../../src/lib/doku/guard.ts"

test("provider guard: all entrypoints fail closed under PAYMENT_PROVIDER_STUB=1", () => {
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

test("provider guard: no outbound fetch when stub flag is set (spy)", async () => {
  const previous = process.env.PAYMENT_PROVIDER_STUB
  let fetches = 0
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => { fetches++; throw new Error("network attempted") }) as any
  process.env.PAYMENT_PROVIDER_STUB = "1"
  try {
    const { createDokuPayment } = await import("../../src/lib/doku/client.ts")
    const { createDokuRefund } = await import("../../src/lib/doku/refund.ts")
    for (const call of [
      () => createDokuPayment({ amount: 1000, invoiceNumber: "INV-X", customerName: "X", customerEmail: "x@t" }),
      () => createDokuRefund({ originalInvoiceNumber: "INV-X", amount: 1000, reason: "x", customerName: "X", customerEmail: "x@t" }),
      () => import("../../src/lib/doku/client.ts").then((m: any) => m.checkDokuPaymentStatus?.("INV-X")),
      () => import("../../src/lib/doku/refund.ts").then((m: any) => m.checkDokuRefundStatus?.("RF1", "INV-X")),
    ]) {
      try { await call() } catch { /* expected guard or missing optional fn */ }
    }
    assert.equal(fetches, 0)
  } finally {
    globalThis.fetch = originalFetch
    if (previous === undefined) delete process.env.PAYMENT_PROVIDER_STUB
    else process.env.PAYMENT_PROVIDER_STUB = previous
  }
})
