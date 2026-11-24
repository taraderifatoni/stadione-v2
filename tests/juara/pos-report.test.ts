import test from "node:test"
import assert from "node:assert/strict"
import { summarizeShift, isSettled, isPending, isRefunded, walkinMethodAllowed } from "../../src/lib/pos/report.ts"

const txn = (o: any) => ({ amount: 100000, payment_method: "doku", status: "completed", ...o })

test("pending money is excluded from gross/net/cash but reported separately", () => {
  const rows = [
    txn({ settlement_status: "settled", amount: 150000 }),
    txn({ settlement_status: "pending", amount: 90000 }),
    txn({ settlement_status: "failed", amount: 70000 }),
    txn({ payment_method: "cash", status: "completed", amount: 50000 }),
  ]
  const s = summarizeShift(rows)
  assert.equal(s.settledGross, 200000)
  assert.equal(s.net, 200000)
  assert.equal(s.pendingTotal, 90000)
  assert.equal(s.failedTotal, 70000)
  assert.equal(s.cashIn, 50000)
  assert.equal(s.pendingCount, 1)
})

test("confirmed refund subtracts from net, stays in gross, and excludes refunded cash", () => {
  const rows = [
    txn({ settlement_status: "settled", amount: 150000 }),
    txn({ settlement_status: "refunded", status: "refunded", amount: 80000 }),
    txn({ payment_method: "cash", status: "refunded", settlement_status: "refunded", amount: 40000 }),
  ]
  const s = summarizeShift(rows)
  assert.equal(s.settledGross, 270000)
  assert.equal(s.refundTotal, 120000)
  assert.equal(s.net, 150000)
  assert.equal(s.cashIn, 0)
  assert.equal(s.refundedCount, 2)
})

test("split cash tender counts only cash rows of settled transactions", () => {
  const rows = [txn({
    settlement_status: "settled", amount: 150000,
    payment_details: { split: [{ method: "cash", amount: 60000 }, { method: "qris", amount: 90000 }] },
  })]
  assert.equal(summarizeShift(rows).cashIn, 60000)
})

test("status semantics: settlement_status is authoritative, not date-derived", () => {
  assert.equal(isSettled(txn({ settlement_status: "settled" })), true)
  assert.equal(isSettled(txn({ settlement_status: "pending" })), false)
  assert.equal(isPending(txn({ status: "completed", settlement_status: "pending" })), true)
  assert.equal(isRefunded(txn({ status: "refunded" })), true)
  assert.equal(isSettled(txn({ status: "completed" })), false, "online without settlement is not settled")
})

test("walkin never offers or accepts DOKU until the server checkout contract is wired", () => {
  assert.equal(walkinMethodAllowed("doku"), false)
  for (const m of ["cash", "qris", "transfer", "debit", "split"]) assert.equal(walkinMethodAllowed(m), true)
})
