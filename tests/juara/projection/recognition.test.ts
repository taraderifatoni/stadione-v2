import test from "node:test"
import assert from "node:assert/strict"
import { amortizeMinor, amortizeMoney } from "../../../src/lib/juara/projection/recognition.ts"
import { money } from "./fixtures/projection-fixtures.ts"

test("amortization: exact truncated share with residual in the last month (100000/3)", () => {
  const parts = amortizeMinor(BigInt(100000), 3)
  assert.deepEqual(parts.map(String), ["33333", "33333", "33334"])
  assert.equal(parts.reduce((a, b) => a + b, BigInt(0)).toString(), "100000")
})

test("amortization: hand-computed residual for 100000/7", () => {
  // 14285 * 6 = 85710; residual = 100000 - 85710 = 14290
  const parts = amortizeMinor(BigInt(100000), 7)
  assert.deepEqual(parts.map(String), ["14285", "14285", "14285", "14285", "14285", "14285", "14290"])
  assert.equal(parts.reduce((a, b) => a + b, BigInt(0)).toString(), "100000")
})

test("amortization: small totals and single month", () => {
  assert.deepEqual(amortizeMinor(BigInt(1), 1).map(String), ["1"])
  assert.deepEqual(amortizeMinor(BigInt(1), 3).map(String), ["0", "0", "1"])
  assert.deepEqual(amortizeMinor(BigInt(0), 3).map(String), ["0", "0", "0"])
})

test("amortization: negative totals use the same deterministic residual-last rule", () => {
  assert.deepEqual(amortizeMinor(BigInt(-100000), 3).map(String), ["-33333", "-33333", "-33334"])
})

test("amortizeMoney returns fresh exact MoneyDTO objects", () => {
  const input = money("100000")
  const parts = amortizeMoney(input, 3)
  assert.deepEqual(parts.map((p) => p.amountMinor), ["33333", "33333", "33334"])
  assert.equal(parts[0].currency, "IDR")
  assert.equal(parts[0].scale, 2)
  assert.notEqual(parts[0], input)
  parts[0].amountMinor = "1"
  assert.equal(input.amountMinor, "100000")
})
