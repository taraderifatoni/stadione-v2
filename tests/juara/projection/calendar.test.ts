import test from "node:test"
import assert from "node:assert/strict"
import {
  classifyEventHorizon,
  isMonthEndDate,
  isValidPeriodString,
  monthsInHorizon,
  nextPeriod,
  periodEndDateExclusive,
  periodStartDate,
  periodsBetween,
} from "../../../src/lib/juara/projection/calendar.ts"

test("calendar: month-end as-of accepts exact last calendar days only", () => {
  for (const ok of ["2026-01-31", "2026-02-28", "2028-02-29", "2026-04-30", "2026-12-31"]) {
    assert.equal(isMonthEndDate(ok), true, ok)
  }
  for (const bad of ["2026-02-29", "2028-02-28", "2026-07-15", "2026-13-31", "2026-07", "2026-07-31T00:00:00+07:00", "", null, undefined]) {
    assert.equal(isMonthEndDate(bad), false, String(bad))
  }
})

test("calendar: period string validation is strict YYYY-MM", () => {
  for (const ok of ["2026-01", "2026-12", "0001-01", "9999-12"]) {
    assert.equal(isValidPeriodString(ok), true, ok)
  }
  for (const bad of ["2026-00", "2026-13", "2026-1", "26-01", "2026/01", "2026-01-01", "", null, 202607]) {
    assert.equal(isValidPeriodString(bad), false, String(bad))
  }
})

test("calendar: single-month horizon and half-open period boundaries", () => {
  assert.deepEqual(periodsBetween("2026-07", "2026-07-31"), ["2026-07"])
  assert.equal(monthsInHorizon("2026-07", "2026-07-31"), 1)
  assert.equal(periodStartDate("2026-07"), "2026-07-01")
  assert.equal(periodEndDateExclusive("2026-07"), "2026-08-01")
  assert.equal(nextPeriod("2026-07"), "2026-08")
  assert.equal(nextPeriod("2026-12"), "2027-01")
  assert.equal(periodStartDate("2026-12"), "2026-12-01")
  assert.equal(periodEndDateExclusive("2026-12"), "2027-01-01")
})

test("calendar: horizon crosses fiscal/calendar year deterministically", () => {
  assert.deepEqual(periodsBetween("2026-11", "2027-02-28"), [
    "2026-11",
    "2026-12",
    "2027-01",
    "2027-02",
  ])
  assert.equal(monthsInHorizon("2026-11", "2027-02-28"), 4)
})

test("calendar: horizon technical maximum is 120 months inclusive", () => {
  const periods = periodsBetween("2016-01", "2025-12-31")
  assert.equal(monthsInHorizon("2016-01", "2025-12-31"), 120)
  assert.equal(periods.length, 120)
  assert.equal(periods[0], "2016-01")
  assert.equal(periods[119], "2025-12")
})

test("calendar: event boundary classification (inclusive start/as-of, explicit exclusion)", () => {
  assert.equal(classifyEventHorizon("2026-07-01", "2026-07", "2026-07-31"), "INCLUDED")
  assert.equal(classifyEventHorizon("2026-07-31", "2026-07", "2026-07-31"), "INCLUDED")
  assert.equal(classifyEventHorizon("2026-02-28", "2026-02", "2026-02-28"), "INCLUDED")
  assert.equal(classifyEventHorizon("2028-02-29", "2028-02", "2028-02-29"), "INCLUDED")
  assert.equal(classifyEventHorizon("2026-03-01", "2026-02", "2026-02-28"), "AFTER_AS_OF")
  assert.equal(classifyEventHorizon("2026-06-30", "2026-07", "2026-07-31"), "BEFORE_HORIZON")
  assert.equal(classifyEventHorizon("2026-01-31", "2026-02", "2026-02-28"), "BEFORE_HORIZON")
})
