import test from "node:test"
import assert from "node:assert/strict"
import { computeScr, validateScrThresholdsPolicy } from "../../../src/lib/juara/projection/scr.ts"
import { money } from "./fixtures/projection-fixtures.ts"

const T = { greenMax: 5800, yellowMax: 6500 }

test("SCR: available exact ratio and inclusive zone boundaries", () => {
  const green = computeScr(money("5800"), money("10000"), 1, T)
  assert.equal(green.status, "AVAILABLE")
  if (green.status !== "AVAILABLE") return
  assert.equal(green.roundedRatioBps, "5800")
  assert.equal(green.zone, "GREEN")
  assert.deepEqual(green.thresholdsBps, { greenMax: 5800, yellowMax: 6500 })

  const yellowLower = computeScr(money("5801"), money("10000"), 1, T)
  assert.equal(yellowLower.status, "AVAILABLE")
  if (yellowLower.status === "AVAILABLE") {
    assert.equal(yellowLower.roundedRatioBps, "5801")
    assert.equal(yellowLower.zone, "YELLOW")
  }

  const yellowUpper = computeScr(money("6500"), money("10000"), 1, T)
  assert.equal(yellowUpper.status, "AVAILABLE")
  if (yellowUpper.status === "AVAILABLE") {
    assert.equal(yellowUpper.roundedRatioBps, "6500")
    assert.equal(yellowUpper.zone, "YELLOW")
  }

  const red = computeScr(money("6501"), money("10000"), 1, T)
  assert.equal(red.status, "AVAILABLE")
  if (red.status === "AVAILABLE") {
    assert.equal(red.roundedRatioBps, "6501")
    assert.equal(red.zone, "RED")
  }
})

test("SCR: half-up rounding ties away from zero (1/32 = 312.5 bps -> 313)", () => {
  const positive = computeScr(money("1"), money("32"), 1, T)
  assert.equal(positive.status, "AVAILABLE")
  if (positive.status === "AVAILABLE") {
    assert.equal(positive.roundedRatioBps, "313")
    assert.equal(positive.zone, "GREEN")
  }

  const negative = computeScr(money("-1"), money("32"), 1, T)
  assert.equal(negative.status, "AVAILABLE")
  if (negative.status === "AVAILABLE") {
    assert.equal(negative.roundedRatioBps, "-313")
  }

  const third = computeScr(money("1"), money("3"), 1, T)
  assert.equal(third.status, "AVAILABLE")
  if (third.status === "AVAILABLE") assert.equal(third.roundedRatioBps, "3333")
})

test("SCR: missing denominator is UNAVAILABLE without a default denominator", () => {
  const res = computeScr(money("1000"), money("0"), 0, T)
  assert.equal(res.status, "UNAVAILABLE")
  if (res.status !== "UNAVAILABLE") return
  assert.equal(res.reason, "DENOMINATOR_MISSING")
  assert.equal(res.numerator?.amountMinor, "1000")
  assert.equal(res.denominator, undefined)
  assert.deepEqual(res.unavailableFields, ["scrDenominator"])
})

test("SCR: zero and negative denominators are explicit UNAVAILABLE states, never available/compliant", () => {
  const zero = computeScr(money("1000"), money("0"), 1, T)
  assert.equal(zero.status, "UNAVAILABLE")
  if (zero.status === "UNAVAILABLE") {
    assert.equal(zero.reason, "DENOMINATOR_ZERO")
    assert.equal(zero.numerator?.amountMinor, "1000")
    assert.equal(zero.denominator?.amountMinor, "0")
    assert.deepEqual(zero.unavailableFields, ["scrDenominator"])
  }

  const negative = computeScr(money("1000"), money("-500"), 1, T)
  assert.equal(negative.status, "UNAVAILABLE")
  if (negative.status === "UNAVAILABLE") {
    assert.equal(negative.reason, "DENOMINATOR_NEGATIVE")
    assert.equal(negative.numerator?.amountMinor, "1000")
    assert.equal(negative.denominator?.amountMinor, "-500")
    assert.deepEqual(negative.unavailableFields, ["scrDenominator"])
  }
})

test("SCR policy: thresholds are explicit model parameters, invalid shapes rejected INVALID_SCR_POLICY", () => {
  const ok = validateScrThresholdsPolicy({ greenMax: 5800, yellowMax: 6500 })
  assert.equal(ok.ok, true)
  if (ok.ok) assert.deepEqual(ok.thresholds, { greenMax: 5800, yellowMax: 6500 })

  const bads: unknown[] = [
    null,
    [],
    {},
    { greenMax: 5800 },
    { greenMax: 5800, yellowMax: 6500, legalCompliance: true },
    { greenMax: -1, yellowMax: 6500 },
    { greenMax: 5800, yellowMax: 10001 },
    { greenMax: 5800.5, yellowMax: 6500 },
    { greenMax: 7000, yellowMax: 6500 },
    { greenMax: "5800", yellowMax: 6500 },
  ]
  for (const bad of bads) {
    const res = validateScrThresholdsPolicy(bad)
    assert.equal(res.ok, false, JSON.stringify(bad))
    if (!res.ok) assert.ok(res.issues.some((i) => i.code === "INVALID_SCR_POLICY"), JSON.stringify(res.issues))
  }
})

test("SCR output does not alias caller thresholds", () => {
  const thresholds = { greenMax: 5800, yellowMax: 6500 }
  const res = computeScr(money("5000"), money("10000"), 1, thresholds)
  thresholds.greenMax = 1
  assert.equal(res.status, "AVAILABLE")
  if (res.status === "AVAILABLE") assert.equal(res.thresholdsBps.greenMax, 5800)
})
