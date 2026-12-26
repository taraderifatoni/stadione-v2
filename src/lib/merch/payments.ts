import "server-only"
import { notifyMerch, orderParties, vendorUserIds } from "./notify"
import { createAdminClient } from "@/lib/supabase/admin"
import { ART_ORDERS_CLOSED, artOrderBlocked } from "./art-orders"
import { createDokuPayment, checkDokuStatus } from "@/lib/doku/client"
import { verifiedBuyer } from "./auth"
import { audit, allowRate, fail, isUuid, json, readJson, sameOrigin } from "./http"
import { notificationTargets, validNotice } from "./signature"
import { newInvoice } from "./orders"

export const invoicePattern = /^SM-[A-F0-9]{24}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function checkoutConfig() {
  const host = process.env.MERCH_CHECKOUT_HOST || ""
  const clientId = process.env.DOKU_CLIENT_ID || ""
  const secret = process.env.DOKU_SECRET_KEY || ""
  const enabled = process.env.MERCH_CHECKOUT === "enabled" && !!host && !!clientId && !!secret
  return { enabled, host, clientId, secret }
}

function siteOrigin(req: Request) {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")
  if (process.env.NODE_ENV === "production") return "https://stadione.pro"
  const origin = req.headers.get("origin")
  if (origin) return origin
  return new URL(req.url).origin
}

async function scheduleReconcile(invoice: string, error: string) {
  try {
    const db = createAdminClient()
    await db.rpc("merch_reconcile_schedule", { p_invoice: invoice, p_error: error.slice(0, 280) })
  } catch { /* queue write failures are reported by the caller */ }
}

async function markReconciled(invoice: string) {
  try {
    const db = createAdminClient()
    await db.from("merch_reconcile_queue").update({ status: "done", updated_at: new Date().toISOString() }).eq("invoice", invoice)
  } catch { /* ignore */ }
}

/**
 * POST /api/merch/checkout — starts (or resumes) a DOKU checkout for one billing
 * part of an owned order. Body: {"orderId":"uuid","partId":"uuid?"}.
 * Never accepts amounts or prices from the client.
 */
export async function startCheckout(req: Request): Promise<Response> {
  if (req.method !== "POST") return fail(405, "Metode tidak diizinkan")
  const cfg = checkoutConfig()
  if (!cfg.enabled) return fail(503, "Pembayaran belum dibuka. Coba lagi nanti.")
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const user = await verifiedBuyer()
  if (!user?.email) return fail(401, "Masuk dengan akun terverifikasi")
  if (!(await allowRate(`checkout:${user.id}`, 30, 300))) return fail(429, "Terlalu banyak percobaan checkout. Coba lagi nanti.")
  const parsed = await readJson(req, 4096)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  if (Object.keys(input).some(k => !["orderId", "partId"].includes(k))) return fail(400, "Field tidak dikenal")
  if (typeof input.orderId !== "string" || !UUID_RE.test(input.orderId)) return fail(400, "orderId tidak valid")
  if (input.partId != null && (typeof input.partId !== "string" || !UUID_RE.test(input.partId))) {
    return fail(400, "partId tidak valid")
  }

  const db = createAdminClient()
  const { data: order, error: oe } = await db.from("merch_orders").select("*").eq("id", input.orderId).maybeSingle()
  if (oe) return fail(503, "Basis data sibuk")
  if (!order) return fail(404, "Pesanan tidak ditemukan")
  const { data: partsData } = await db.from("merch_order_parts").select("*")
    .eq("order_id", order.id).order("created_at")
  const parts = (partsData || []) as any[]
  if (!parts.length) return fail(409, "Porsi pembayaran belum siap")
  const isBuyer = order.buyer_id === user.id
  const isPayer = parts.some(p => p.payer_user_id === user.id)
  if (!isBuyer && !isPayer) return fail(404, "Pesanan tidak ditemukan")

  const now = new Date()
  if (order.state === "quoted" && new Date(order.quote_expires_at) <= now) {
    // Keep state='quoted' (invoice must stay null per 001 check); release the hold and expire the quote.
    await db.rpc("merch_release", { p_order: order.id })
    await db.from("merch_quotes").update({ status: "expired" }).eq("id", order.quote_id).eq("status", "open")
    return fail(409, "Penawaran kedaluwarsa. Buat pesanan baru.")
  }
  if (["paid", "refunded", "expired"].includes(order.state)) {
    return json({ ok: false, error: "Pesanan tidak dapat dibayar", state: order.state }, 409)
  }
  // If every part is still unpaid and the quote reservation expired, release the hold.
  const anyPaid = parts.some(p => p.status === "paid")
  if (!anyPaid && ["creating", "pending"].includes(order.state) && new Date(order.quote_expires_at) <= now) {
    if (order.invoice) {
      await db.from("merch_orders").update({ state: "expired", updated_at: now.toISOString() })
        .eq("id", order.id).in("state", ["creating", "pending"])
      await db.rpc("merch_release", { p_order: order.id })
    }
    await db.from("merch_order_parts").update({ invoice: null, checkout_url: null }).eq("order_id", order.id).eq("status", "pending")
    return fail(409, "Penawaran kedaluwarsa. Buat pesanan baru.")
  }

  // Berlaku juga untuk tautan pembayaran yang sudah pernah dibuat.
  if (artOrderBlocked(order.snapshot?.design)) return fail(409, ART_ORDERS_CLOSED)

  let part: any
  if (input.partId) {
    part = parts.find(p => p.id === input.partId)
    if (!part) return fail(404, "Porsi pembayaran tidak ditemukan")
  } else {
    const pending = parts.filter(p => p.status === "pending")
    if (!pending.length) return json({ ok: true, paid: true, state: order.state }, 200)
    part = pending.find(p => p.payer_user_id === user.id) ||
      (isBuyer ? pending.find(p => p.payer_user_id == null) : undefined)
    if (!part) return fail(403, "Bukan porsi pembayaran Anda")
  }
  // A part bound to another account can only be paid by that account. Unassigned parts
  // (ketua/manual member) can be paid by the order buyer.
  if (part.payer_user_id !== user.id && !(isBuyer && part.payer_user_id == null)) {
    return fail(403, "Bukan porsi pembayaran Anda")
  }
  if (part.status === "paid") return json({ ok: true, paid: true, state: order.state, partId: part.id }, 200)
  if (part.status !== "pending") return fail(409, "Porsi pembayaran tidak dapat dibayar")
  if (part.checkout_url) {
    return json({ ok: true, url: part.checkout_url, invoice: part.invoice, partId: part.id, state: order.state }, 200)
  }

  // Assign a stable invoice per part (retry-safe).
  let invoice: string | null = part.invoice || null
  if (!invoice) {
    invoice = newInvoice()
    const { data: saved, error: pe } = await db.from("merch_order_parts")
      .update({ invoice }).eq("id", part.id).is("invoice", null).eq("status", "pending").select("invoice").maybeSingle()
    if (pe) return fail(503, "Gagal menyiapkan invoice")
    if (!saved) {
      const { data: again } = await db.from("merch_order_parts").select("invoice,status,checkout_url").eq("id", part.id).maybeSingle()
      if (!again?.invoice) return fail(409, "Porsi pembayaran sedang diproses")
      invoice = again.invoice
      if (again.checkout_url) return json({ ok: true, url: again.checkout_url, invoice, partId: part.id, state: order.state }, 200)
    }
  }

  if (!invoice) return fail(500, "Gagal menyiapkan invoice")
  const partInvoice: string = invoice
  // Move the order into an active checkout state, keeping invoice non-null per 001 contract.
  if (order.state === "quoted") {
    const { data: moved } = await db.from("merch_orders")
      .update({ state: "creating", invoice, updated_at: new Date().toISOString() })
      .eq("id", order.id).eq("state", "quoted").gt("quote_expires_at", new Date().toISOString())
      .select("id").maybeSingle()
    if (!moved) {
      const { data: check } = await db.from("merch_orders").select("state").eq("id", order.id).maybeSingle()
      if (check?.state === "quoted") return fail(409, "Penawaran kedaluwarsa. Buat pesanan baru.")
    }
    order.state = "creating"
    order.invoice = invoice
  } else if (order.invoice !== invoice) {
    // Keep order.invoice pointed at the latest checkout attempt for this order.
    await db.from("merch_orders").update({ invoice, updated_at: new Date().toISOString() })
      .eq("id", order.id).in("state", ["creating", "pending"])
    order.invoice = invoice
  }

  try {
    const payment = await createDokuPayment({
      amount: Number(part.amount_idr),
      invoiceNumber: partInvoice,
      customerName: (user.user_metadata?.full_name as string) || "Pembeli Stadione",
      customerEmail: user.email,
      customerPhone: (user.phone as string) || undefined,
      itemName: "Stadione Merch",
      callbackUrl: `${siteOrigin(req)}/merch/orders/${order.id}`,
    })
    let url: URL
    try { url = new URL(payment.payment_url) } catch { throw new Error("invalid_payment_url") }
    if (payment.invoice_number !== partInvoice || url.protocol !== "https:" ||
        url.host !== cfg.host || url.username || url.password) {
      await scheduleReconcile(partInvoice, "checkout url validation failed")
      return fail(502, "Halaman pembayaran belum aman dibuka. Coba lagi.")
    }
    const { data: updatedPart, error: ue } = await db.from("merch_order_parts")
      .update({ checkout_url: url.href }).eq("id", part.id).eq("status", "pending").select("id").maybeSingle()
    if (ue) return fail(503, "Gagal menyimpan tautan pembayaran")
    if (!updatedPart) return fail(409, "Porsi pembayaran berubah")
    await db.from("merch_orders")
      .update({ state: "pending", checkout_url: order.checkout_url || url.href, updated_at: new Date().toISOString() })
      .eq("id", order.id).in("state", ["creating", "pending"])
    await audit(user.id, "buyer", "checkout_init", "merch_orders", order.id, {
      part_id: part.id, invoice: partInvoice, amount_idr: Number(part.amount_idr),
    })
    return json({ ok: true, url: url.href, invoice: partInvoice, partId: part.id, state: "pending" }, 200)
  } catch (e: any) {
    // Keep the reservation. A timeout does not prove that DOKU rejected the charge.
    const reason = String(e?.message || "doku error")
    if (!/invalid_payment_url|url validation/.test(reason)) await scheduleReconcile(partInvoice, "checkout create error")
    return json({ ok: false, error: "Pembayaran sedang bermasalah. Coba lagi sebentar.", state: "creating", partId: part.id }, 503)
  }
}

async function applyRefundForInvoice(orderId: string, amount: number, invoice: string, buyerId: string) {
  const db = createAdminClient()
  const key = `doku-refund:${invoice}`
  let existing: any = null
  const { data: found } = await db.from("merch_refunds").select("*").eq("idempotency_key", key).maybeSingle()
  existing = found
  if (!existing) {
    const { data: created, error } = await db.from("merch_refunds").insert({
      order_id: orderId, amount_idr: amount, reason: `Refund DOKU ${invoice}`,
      status: "approved", requested_by: buyerId, idempotency_key: key,
      decided_at: new Date().toISOString(), decision_note: "Refund dari DOKU",
    }).select("*").maybeSingle()
    if (error && !/duplicate|unique/i.test(error.message)) throw new Error(error.message)
    if (created) existing = created
    else {
      const { data: again } = await db.from("merch_refunds").select("*").eq("idempotency_key", key).maybeSingle()
      existing = again
    }
  }
  if (!existing) throw new Error("refund record failed")
  if (existing.status === "processed") return true
  if (existing.status !== "approved") {
    await db.from("merch_refunds").update({ status: "approved", decided_at: new Date().toISOString() }).eq("id", existing.id)
  }
  const { error } = await db.rpc("merch_refund_apply", { p_refund: existing.id, p_admin: null })
  if (error) throw new Error(error.message)
  return true
}

/**
 * Reconcile an invoice against DOKU Check Status and apply the resulting state
 * exactly once. Never trusts the caller's amount over the server record.
 */
export async function reconcile(invoice: string, expected?: { amount?: number; status?: string }): Promise<Response> {
  if (typeof invoice !== "string" || !invoicePattern.test(invoice)) return fail(400, "Invoice tidak valid")
  const db = createAdminClient()
  const { data: part, error: pe } = await db.from("merch_order_parts")
    .select("*").eq("invoice", invoice).maybeSingle()
  if (pe) return fail(503, "Basis data sibuk")
  let order: any = null
  let expectedAmount = 0
  let partId: string | null = null
  if (part) {
    partId = part.id
    expectedAmount = Number(part.amount_idr)
    const { data: o, error: oe } = await db.from("merch_orders").select("*").eq("id", part.order_id).maybeSingle()
    if (oe) return fail(503, "Basis data sibuk")
    order = o
  } else {
    const { data: o, error: oe } = await db.from("merch_orders").select("*").eq("invoice", invoice).maybeSingle()
    if (oe) return fail(503, "Basis data sibuk")
    order = o
    if (order) expectedAmount = Number(order.total_idr)
  }
  if (!order) return fail(404, "Invoice tidak ditemukan")
  if (expected?.amount != null && (!Number.isSafeInteger(expected.amount) || expected.amount !== expectedAmount)) {
    await scheduleReconcile(invoice, "amount mismatch")
    return fail(409, "Nominal notifikasi tidak cocok")
  }
  let result: Awaited<ReturnType<typeof checkDokuStatus>>
  try {
    result = await checkDokuStatus(invoice)
  } catch {
    await scheduleReconcile(invoice, "status check failed")
    return fail(503, "Status pembayaran belum bisa dipastikan. Coba lagi sebentar.")
  }
  const raw = result.raw || {}
  const rawOrder = raw.order || {}
  const currency = rawOrder.currency
  if (result.invoiceNumber !== invoice || result.amount !== expectedAmount || (currency && currency !== "IDR")) {
    await scheduleReconcile(invoice, "status mismatch")
    return fail(409, "Status pembayaran tidak cocok dengan pesanan")
  }
  if (expected?.status && result.status !== expected.status) {
    await scheduleReconcile(invoice, "notification/status mismatch")
    return fail(503, "Status notifikasi belum selaras")
  }
  const map: Record<string, "paid" | "expired" | "refunded"> = {
    SUCCESS: "paid", EXPIRED: "expired", REFUNDED: "refunded",
  }
  const state = map[result.status]
  if (!state) return json({ ok: true, settled: false, status: result.status }, 200)

  try {
    if (state === "refunded") {
      if (order.state === "paid") {
        await applyRefundForInvoice(order.id, expectedAmount, invoice, order.buyer_id)
        await markReconciled(invoice)
        return json({ ok: true, settled: true, state: "refunded" }, 200)
      }
      await scheduleReconcile(invoice, "refund for non-paid order")
      return fail(503, "Refund memerlukan penanganan manual")
    }
    if (partId) {
      const { data: row, error } = await db.rpc("merch_part_confirm", {
        p_order: order.id, p_part: partId, p_invoice: invoice, p_amount: expectedAmount, p_state: state,
      })
      if (error) {
        const msg = error.message || "part confirm failed"
        await scheduleReconcile(invoice, msg)
        return fail(/mismatch|not payable|not found/i.test(msg) ? 409 : 503, "Rekonsiliasi porsi gagal")
      }
      await markReconciled(invoice)
      return json({ ok: true, settled: true, state: row, partId }, 200)
    }
    const { data: st, error } = await db.rpc("merch_order_settle", {
      p_order: order.id, p_invoice: invoice, p_total: expectedAmount, p_state: state,
    })
    if (error) {
      const msg = error.message || "settle failed"
      await scheduleReconcile(invoice, msg)
      return fail(/mismatch|transition|not payable/i.test(msg) ? 409 : 503, "Rekonsiliasi pesanan gagal")
    }
    if (state === "expired") await db.rpc("merch_release", { p_order: order.id })
    if (state === "paid") {
      const { vendor } = await orderParties(order.id)
      if (vendor) await notifyMerch(await vendorUserIds(vendor), "merch.order_new", "Pesanan baru menunggu jawabanmu", "Terima atau tolak dalam 24 jam.", "/merch/partner", order.id)
    }
    await markReconciled(invoice)
    return json({ ok: true, settled: true, state: st ?? state }, 200)
  } catch (e: any) {
    await scheduleReconcile(invoice, String(e?.message || "reconcile error"))
    return fail(503, "Rekonsiliasi gagal sementara")
  }
}

/** Trusted callback handler. Validates signature over raw body before any side effect. */
export async function merchCallback(req: Request, raw: string): Promise<Response> {
  if (!validNotice(req.headers, raw, notificationTargets("/api/payment/callback"))) {
    return fail(401, "Signature notifikasi tidak valid")
  }
  let notice: any
  try { notice = JSON.parse(raw) } catch { return fail(400, "JSON tidak valid") }
  const invoice = notice?.order?.invoice_number
  if (typeof invoice !== "string" || !invoicePattern.test(invoice)) return fail(400, "Invoice tidak valid")
  if (notice.order?.currency && notice.order.currency !== "IDR") return fail(409, "Mata uang tidak didukung")
  const merchantEnv = process.env.DOKU_MERCHANT_ID
  if (merchantEnv) {
    const payloadMerchant = notice.order?.merchant_id ?? notice.merchant_id
    if (String(payloadMerchant ?? "") !== merchantEnv) return fail(409, "Merchant tidak cocok")
  }
  const status = notice.transaction?.status
  if (!["SUCCESS", "EXPIRED", "REFUNDED"].includes(status)) {
    return json({ ok: true, settled: false }, 200)
  }
  const amount = Number(notice.order?.amount)
  if (!Number.isSafeInteger(amount) || amount <= 0) return fail(400, "Nominal tidak valid")
  try {
    return await reconcile(invoice, { amount, status })
  } catch {
    return fail(503, "Rekonsiliasi sementara gagal")
  }
}
