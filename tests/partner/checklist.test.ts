import test from "node:test"
import assert from "node:assert/strict"
import { buildVenueChecklist, buildVendorChecklist } from "../../src/lib/partner/checklist.ts"

test("venue baru disetujui: 1 dari 7 selesai, langkah berikutnya jam buka", () => {
  const p = buildVenueChecklist({ slug: "a", hasHours: false, courtCount: 0, hasRealPrice: false, bookable: false, hasPayout: false, bookingCount: 0 })
  assert.equal(p.doneCount, 1)
  assert.equal(p.total, 7)
  assert.equal(p.next?.key, "hours")
  assert.equal(p.complete, false)
})

test("venue lengkap: semua selesai", () => {
  const p = buildVenueChecklist({ slug: "a", hasHours: true, courtCount: 2, hasRealPrice: true, bookable: true, hasPayout: true, bookingCount: 3 })
  assert.equal(p.complete, true)
  assert.equal(p.percent, 100)
  assert.equal(p.next, null)
})

test("slug di tautan di-encode", () => {
  const p = buildVenueChecklist({ slug: "a b", hasHours: false, courtCount: 0, hasRealPrice: false, bookable: false, hasPayout: false, bookingCount: 0 })
  assert.match(p.steps[1].href || "", /a%20b/)
})

test("vendor draft lalu diajukan lalu terverifikasi", () => {
  const draft = buildVendorChecklist({ status: "draft", serviceCount: 1, slotCount: 0, orderCount: 0, hasPayout: false })
  assert.equal(draft.next?.key, "capacity")
  const pending = buildVendorChecklist({ status: "pending", serviceCount: 1, slotCount: 1, orderCount: 0, hasPayout: false })
  assert.equal(pending.steps.find((s) => s.key === "submit")?.done, true)
  assert.equal(pending.next?.key, "payout")
  const ok = buildVendorChecklist({ status: "verified", serviceCount: 1, slotCount: 1, orderCount: 1, hasPayout: true })
  assert.equal(ok.complete, true)
})
