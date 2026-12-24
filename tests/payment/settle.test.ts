import test from "node:test"
import assert from "node:assert/strict"
import { FakeDb, asClient } from "./fake-db.ts"
import { confirmPaidBooking, settleFailed, settlePaid, type PaymentRow } from "../../src/lib/payment/apply.ts"
import { reconcilePayment, type DokuStatus } from "../../src/lib/payment/reconcile.ts"

const INV = "STD-TEST-1"
function world(over: Record<string, any> = {}) {
  const db = new FakeDb({
    bookings: [{ id: "b1", venue_id: "v1", user_id: "u1", court_slot_id: "s1", booking_date: "2026-12-25", start_time: "06:00:00", end_time: "07:00:00", status: "pending", cancelled_reason: null, promo_id: "p1", ...over }],
    promos: [{ id: "p1", current_usage: 0 }],
    payment_records: [{ id: "pay1", user_id: "u1", venue_id: "v1", reference_type: "booking", reference_id: "b1", amount: 10000, status: "pending", doku_invoice_id: INV }],
    venue_roles: [{ venue_id: "v1", user_id: "owner1", role: "owner" }, { venue_id: "v1", user_id: "staff1", role: "staff" }],
    notifications: [], payment_issues: [],
  })
  return { db, c: asClient(db), pay: () => db.rows("payment_records")[0] as PaymentRow, bk: () => db.rows("bookings")[0] }
}
const ok = (amount = 10000): DokuStatus => ({ status: "SUCCESS", amount, paymentDate: "2026-12-24T15:59:26Z", channel: "VIRTUAL_ACCOUNT_BRI", raw: { x: 1 } })

test("pay confirms the booking, counts the promo once, notifies once", async () => {
  const w = world()
  assert.equal(await reconcilePayment(w.c, w.pay(), async () => ok()), "paid")
  assert.equal(w.pay().status, "paid")
  assert.equal(w.bk().status, "confirmed")
  assert.equal(w.db.rows("promos")[0].current_usage, 1)
  assert.equal(w.db.rows("notifications").length, 1)
})

test("webhook and status check racing: effects applied exactly once", async () => {
  const w = world()
  const snapshot = { ...w.pay() }
  const results = await Promise.all([
    settlePaid(w.c, snapshot, { channel: "webhook" }),
    reconcilePayment(w.c, { ...snapshot }, async () => ok()),
    reconcilePayment(w.c, { ...snapshot }, async () => ok()),
  ])
  assert.deepEqual(results.filter((r) => r === "applied"), ["applied"])
  assert.equal(w.db.rows("promos")[0].current_usage, 1)
  assert.equal(w.db.rows("notifications").length, 1)
  assert.equal(w.bk().status, "confirmed")
})

test("amount mismatch changes nothing", async () => {
  const w = world()
  assert.equal(await reconcilePayment(w.c, w.pay(), async () => ok(9999)), "mismatch")
  assert.equal(w.pay().status, "pending")
  assert.equal(w.bk().status, "pending")
  assert.equal(w.db.rows("promos")[0].current_usage, 0)
})

test("DOKU error or still pending leaves everything untouched", async () => {
  const w = world()
  assert.equal(await reconcilePayment(w.c, w.pay(), async () => { throw new Error("boom") }), "error")
  assert.equal(await reconcilePayment(w.c, w.pay(), async () => ({ status: "PENDING", amount: 10000 })), "pending")
  assert.equal(w.pay().status, "pending")
  assert.equal(w.bk().status, "pending")
})

test("failed / expired payment cancels the pending booking with reason payment_failed and cannot be revived", async () => {
  const w = world()
  assert.equal(await reconcilePayment(w.c, w.pay(), async () => ({ status: "PENDING", orderStatus: "ORDER_EXPIRED", amount: 10000 })), "failed")
  assert.equal(w.pay().status, "expired")
  assert.equal(w.bk().status, "cancelled")
  assert.equal(w.bk().cancelled_reason, "payment_failed")
  assert.equal(await confirmPaidBooking(w.c, "b1", w.pay()), "cancelled_by_user")
})

test("paid after the hold was released and slot still free: booking is revived", async () => {
  const w = world({ status: "cancelled", cancelled_reason: "unpaid_timeout" })
  assert.equal(await reconcilePayment(w.c, w.pay(), async () => ok()), "paid")
  assert.equal(w.bk().status, "confirmed")
  assert.equal(w.bk().cancelled_reason, null)
  assert.equal(w.db.rows("payment_issues").length, 0)
  assert.equal(w.db.rows("promos")[0].current_usage, 1)
})

test("paid after the slot was taken by someone else: not confirmed, admin sees an issue and notification", async () => {
  const w = world({ status: "cancelled", cancelled_reason: "unpaid_timeout" })
  w.db.rows("bookings").push({ id: "b2", venue_id: "v1", user_id: "u2", court_slot_id: "s1", booking_date: "2026-12-25", start_time: "06:00:00", end_time: "07:00:00", status: "confirmed" })
  assert.equal(await reconcilePayment(w.c, w.pay(), async () => ok()), "paid")
  assert.equal(w.pay().status, "paid") // the money is recorded
  assert.equal(w.bk().status, "cancelled") // but the booking is not forced
  const issues = w.db.rows("payment_issues")
  assert.equal(issues.length, 1)
  assert.equal(issues[0].kind, "paid_slot_taken")
  assert.equal(issues[0].venue_id, "v1")
  const notes = w.db.rows("notifications").filter((n) => n.type === "payment_issue")
  assert.deepEqual(notes.map((n) => n.user_id), ["owner1"]) // owners/managers only, not plain staff
  assert.equal(w.db.rows("promos")[0].current_usage, 0)
})

test("booking cancelled by the buyer is never revived by a late payment; it is reported for refund", async () => {
  const w = world({ status: "cancelled", cancelled_reason: null })
  assert.equal(await reconcilePayment(w.c, w.pay(), async () => ok()), "paid")
  assert.equal(w.bk().status, "cancelled")
  const issues = w.db.rows("payment_issues")
  assert.equal(issues.length, 1)
  assert.equal(issues[0].kind, "paid_booking_cancelled")
  assert.equal(w.db.rows("promos")[0].current_usage, 0)
})

test("a second late notification does not duplicate the issue", async () => {
  const w = world({ status: "cancelled", cancelled_reason: null })
  await confirmPaidBooking(w.c, "b1", w.pay())
  await confirmPaidBooking(w.c, "b1", w.pay())
  assert.equal(w.db.rows("payment_issues").length, 1)
})

test("membership: pending becomes active only after verified payment", async () => {
  const db = new FakeDb({
    members: [{ id: "m1", user_id: "u1", venue_id: "v1", plan_id: "pl1", status: "pending" }],
    membership_plans: [{ id: "pl1", billing_cycle: "monthly" }],
    payment_records: [{ id: "pay2", user_id: "u1", venue_id: "v1", reference_type: "membership", reference_id: "m1", amount: 150000, status: "pending", doku_invoice_id: "STD-M1" }],
    notifications: [],
  })
  const pay = db.rows("payment_records")[0] as PaymentRow
  assert.equal(await reconcilePayment(asClient(db), pay, async () => ({ status: "PENDING", amount: 150000 })), "pending")
  assert.equal(db.rows("members")[0].status, "pending")
  assert.equal(await reconcilePayment(asClient(db), pay, async () => ({ status: "SUCCESS", amount: 150000 })), "paid")
  assert.equal(db.rows("members")[0].status, "active")
  assert.ok(db.rows("members")[0].end_date > db.rows("members")[0].start_date)
})

test("settleFailed twice only releases once", async () => {
  const w = world()
  assert.equal(await settleFailed(w.c, w.pay(), "failed"), true)
  assert.equal(await settleFailed(w.c, { ...w.pay(), status: "pending" }, "failed"), false)
})
