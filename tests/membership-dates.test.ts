import test from "node:test"
import assert from "node:assert/strict"
import { membershipEndDate } from "../src/lib/membership-dates.ts"

test("monthly, quarterly and yearly end dates", () => {
  assert.equal(membershipEndDate("2026-12-24", "monthly"), "2027-01-24")
  assert.equal(membershipEndDate("2026-12-24", "quarterly"), "2027-03-24")
  assert.equal(membershipEndDate("2026-12-24", "yearly"), "2027-12-24")
  assert.equal(membershipEndDate("2026-12-24", undefined), "2027-12-24")
})
