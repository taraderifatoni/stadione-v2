/** Narrow, injectable data boundary for W01 routes. Enables route-level tests with fakes. */
import { createAdminClient } from "@/lib/supabase/admin"

export type DbResult<T> = { data: T | null; error: { message: string } | null }

export interface PaymentDb {
  processNotification(args: Record<string, unknown>): Promise<DbResult<any>>
  paymentByInvoice(invoice: string): Promise<DbResult<any>>
  booking(id: string): Promise<DbResult<any>>
  member(id: string): Promise<DbResult<any>>
  plan(id: string): Promise<DbResult<any>>
  venueRole(userId: string, venueId: string): Promise<DbResult<any>>
  paymentByReference(referenceId: string): Promise<DbResult<any>>
  insertPayment(row: Record<string, unknown>): Promise<DbResult<any>>
  refundAttempt(key: string): Promise<DbResult<any>>
  insertRefundAttempt(row: Record<string, unknown>): Promise<DbResult<any>>
  updateRefundAttempt(key: string, patch: Record<string, unknown>): Promise<DbResult<any>>
  posTransaction(id: string): Promise<DbResult<any>>
  updatePosTransaction(id: string, patch: Record<string, unknown>): Promise<DbResult<any>>
  updateBooking(id: string, patch: Record<string, unknown>): Promise<DbResult<any>>
  insertRefund(row: Record<string, unknown>): Promise<DbResult<any>>
  finalizeRefund(key: string): Promise<DbResult<any>>
  paymentIntent(key: string): Promise<DbResult<any>>
  insertIntent(row: Record<string, unknown>): Promise<DbResult<any>>
  updateIntent(key: string, patch: Record<string, unknown>, expectedRequestId?: string): Promise<DbResult<any>>
  retryRefundAttempt(key: string): Promise<DbResult<any>>
  claimIntent(key: string): Promise<DbResult<any>>
  finalizeOfflineRefund(key: string): Promise<DbResult<any>>
  prepareCheckout(args: Record<string, unknown>): Promise<DbResult<any>>
  completeIntent(key: string, token: string, invoice: string, url: string): Promise<DbResult<any>>
  refundPreflight(txnId: string, userId: string, expectedInvoice: string | null, key: string): Promise<DbResult<any>>
}

export function supabasePaymentDb(): PaymentDb {
  const db = createAdminClient()
  const ok = <T>(data: T | null, error: any): DbResult<T> => ({
    data, error: error ? { message: error.message } : null,
  })
  return {
    async processNotification(args) {
      const r = await db.rpc("process_doku_notification", args)
      return ok(r.data, r.error)
    },
    async paymentByInvoice(invoice) {
      const r = await db.from("payment_records").select("*").eq("doku_invoice_id", invoice).maybeSingle()
      return ok(r.data, r.error)
    },
    async booking(id) {
      const r = await db.from("bookings").select("*").eq("id", id).maybeSingle()
      return ok(r.data, r.error)
    },
    async member(id) {
      const r = await db.from("members").select("*").eq("id", id).maybeSingle()
      return ok(r.data, r.error)
    },
    async plan(id) {
      const r = await db.from("membership_plans").select("*").eq("id", id).maybeSingle()
      return ok(r.data, r.error)
    },
    async venueRole(userId, venueId) {
      const r = await db.from("venue_roles").select("role").eq("user_id", userId)
        .eq("venue_id", venueId).maybeSingle()
      return ok(r.data, r.error)
    },
    async paymentByReference(referenceId) {
      const r = await db.from("payment_records").select("*").eq("reference_id", referenceId).maybeSingle()
      return ok(r.data, r.error)
    },
    async insertPayment(row) {
      const r = await db.from("payment_records").insert(row).select().single()
      return ok(r.data, r.error)
    },
    async refundAttempt(key) {
      const r = await db.from("doku_refund_attempts").select("*").eq("idempotency_key", key).maybeSingle()
      return ok(r.data, r.error)
    },
    async insertRefundAttempt(row) {
      const r = await db.from("doku_refund_attempts").insert(row).select().single()
      return ok(r.data, r.error)
    },
    async updateRefundAttempt(key, patch) {
      const r = await db.from("doku_refund_attempts").update(patch).eq("idempotency_key", key).select().single()
      return ok(r.data, r.error)
    },
    async posTransaction(id) {
      const r = await db.from("pos_transactions").select("*, shifts(venue_id)").eq("id", id).maybeSingle()
      return ok(r.data, r.error)
    },
    async updatePosTransaction(id, patch) {
      const r = await db.from("pos_transactions").update(patch).eq("id", id).select().single()
      return ok(r.data, r.error)
    },
    async updateBooking(id, patch) {
      const r = await db.from("bookings").update(patch).eq("id", id).select().single()
      return ok(r.data, r.error)
    },
    async insertRefund(row) {
      const r = await db.from("refunds").insert(row).select().single()
      return ok(r.data, r.error)
    },
    async finalizeRefund(key) {
      const r = await db.rpc("finalize_doku_refund", { p_key: key })
      return ok(r.data, r.error)
    },
    async paymentIntent(key) {
      const r = await db.from("payment_intents").select("*").eq("idempotency_key", key).maybeSingle()
      return ok(r.data, r.error)
    },
    async insertIntent(row) {
      const r = await db.from("payment_intents").insert(row).select().single()
      return ok(r.data, r.error)
    },
    async updateIntent(key, patch, expectedRequestId) {
      let q = db.from("payment_intents").update(patch).eq("idempotency_key", key)
      if (expectedRequestId) q = q.eq("doku_request_id", expectedRequestId)
      const r = await q.select().single()
      return ok(r.data, r.error)
    },
    async retryRefundAttempt(key) {
      const r = await db.from("doku_refund_attempts")
        .update({ status: "pending", updated_at: new Date().toISOString() })
        .eq("idempotency_key", key).eq("status", "failed").select().single()
      return ok(r.data, r.error)
    },
    async claimIntent(key) {
      const r = await db.rpc("claim_payment_intent", { p_key: key })
      return ok(r.data, r.error)
    },
    async finalizeOfflineRefund(key) {
      const r = await db.rpc("finalize_offline_refund", { p_key: key })
      return ok(r.data, r.error)
    },
    async completeIntent(key, token, invoice, url) {
      const r = await db.rpc("complete_checkout_intent", {
        p_key: key, p_token: token, p_invoice: invoice, p_url: url,
      })
      return ok(r.data, r.error)
    },
    async prepareCheckout(args) {
      const r = await db.rpc("prepare_checkout", args)
      return ok(r.data, r.error)
    },
    async refundPreflight(txnId, userId, expectedInvoice, key) {
      const r = await db.rpc("w01_refund_preflight", {
        p_pos_transaction_id: txnId, p_user_id: userId,
        p_expected_invoice: expectedInvoice, p_idempotency_key: key,
      })
      return ok(r.data, r.error)
    },
  }
}
