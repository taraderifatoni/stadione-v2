import { canCancel, progressOf } from "./partner-rules"
import { loadSettings } from "./calendar"
import "server-only"
import { randomBytes } from "node:crypto"
import { createAdminClient } from "@/lib/supabase/admin"
import { ART_ORDERS_CLOSED, artOrderBlocked } from "./art-orders"
import { audit, isUuid } from "./http"

export const newInvoice = () => "SM-" + randomBytes(12).toString("hex").toUpperCase()

/** Create an order from a server-issued, unexpired, owned quote. Idempotent by quote. */
export async function createOrderFromQuote(
  userId: string,
  quoteId: string,
  shipping?: { name: string; phone: string; address: string },
) {
  if (!isUuid(quoteId)) return { ok: false as const, status: 400, error: "Quote tidak valid" }
  const db = createAdminClient()
  const { data: quote } = await db.from("merch_quotes").select("*").eq("id", quoteId).maybeSingle()
  if (!quote) return { ok: false as const, status: 404, error: "Penawaran tidak ditemukan" }
  if (quote.buyer_id !== userId) return { ok: false as const, status: 403, error: "Penawaran milik akun lain" }
  if (quote.status === "consumed" && quote.order_id) {
    return { ok: true as const, orderId: quote.order_id as string, existing: true }
  }
  if (quote.status !== "open") return { ok: false as const, status: 409, error: "Penawaran sudah tidak aktif" }
  if (new Date(quote.expires_at).getTime() <= Date.now()) {
    await db.from("merch_quotes").update({ status: "expired" }).eq("id", quoteId).eq("status", "open")
    return { ok: false as const, status: 409, error: "Penawaran kedaluwarsa. Buat penawaran baru." }
  }
  // Penawaran yang terbit sebelum pemesanan ditutup tidak boleh menjadi pesanan baru.
  if (artOrderBlocked(quote.spec)) return { ok: false as const, status: 409, error: ART_ORDERS_CLOSED }
  const proposalId = quote.spec?.sponsor?.proposal_id as string | undefined
  if (proposalId) {
    const { data: prop } = await db.from("merch_sponsor_proposals").select("id,order_id,status").eq("id", proposalId).maybeSingle()
    if (!prop || prop.status !== "approved" || prop.order_id) {
      return { ok: false as const, status: 409, error: "Subsidi sponsor sudah dipakai atau dicabut" }
    }
  }
  let orderId: string | null = null
  try {
    const { data, error } = await db.rpc("merch_reserve_quote", { p_buyer: userId, p_buyer_quote: quoteId })
    if (error) {
      const msg = error.message || ""
      if (/expired/i.test(msg)) return { ok: false as const, status: 409, error: "Penawaran kedaluwarsa" }
      if (/unavailable|invalid unit/i.test(msg)) return { ok: false as const, status: 409, error: "Kapasitas atau harga vendor berubah. Buat penawaran baru." }
      if (/quote conflict|not owner/i.test(msg)) return { ok: false as const, status: 409, error: "Penawaran bentrok dengan pesanan lain" }
      return { ok: false as const, status: 500, error: "Gagal membuat pesanan" }
    }
    orderId = data as string
  } catch {
    return { ok: false as const, status: 500, error: "Gagal membuat pesanan" }
  }
  if (!orderId) return { ok: false as const, status: 500, error: "Gagal membuat pesanan" }

  if (shipping) {
    await db.from("merch_orders").update({
      ship_name: shipping.name, ship_phone: shipping.phone, ship_address: shipping.address,
      updated_at: new Date().toISOString(),
    }).eq("id", orderId).eq("buyer_id", userId)
  }

  if (proposalId) {
    const { data: claimed } = await db.from("merch_sponsor_proposals")
      .update({ order_id: orderId }).eq("id", proposalId).eq("status", "approved").is("order_id", null)
      .select("id")
    if (!claimed?.length) {
      // Race: another order claimed the subsidy. Expire this order and release its hold.
      await db.from("merch_orders").update({ state: "expired", updated_at: new Date().toISOString() })
        .eq("id", orderId).eq("state", "quoted")
      await db.rpc("merch_release", { p_order: orderId })
      return { ok: false as const, status: 409, error: "Subsidi sponsor baru saja dipakai pesanan lain" }
    }
  }

  const spec = quote.spec || {}
  const parts = Array.isArray(spec.parts) ? spec.parts : []
  const { error: pe } = await db.rpc("merch_parts_init", { p_order: orderId, p_parts: parts })
  if (pe) {
    // Order was reserved before parts init; leave to reconciler rather than releasing an ambiguous order.
    return { ok: false as const, status: 500, error: "Gagal menyiapkan porsi pembayaran" }
  }
  await audit(userId, "buyer", "order_create", "merch_orders", orderId, {
    quote_id: quoteId, kind: quote.kind, total_idr: quote.total_idr,
  })
  return { ok: true as const, orderId, existing: false }
}

/** Owner-scoped order view (never exposes other buyers or raw secrets). */
export async function getOrderView(orderId: string, userId: string) {
  if (!isUuid(orderId)) return null
  const db = createAdminClient()
  const { data: order } = await db.from("merch_orders").select("*").eq("id", orderId).maybeSingle()
  if (!order) return null
  const { data: earlyParts } = await db.from("merch_order_parts").select("id,payer_user_id").eq("order_id", orderId)
  const isBuyer = order.buyer_id === userId
  const isPayer = (earlyParts || []).some((p: any) => p.payer_user_id === userId)
  if (!isBuyer && !isPayer) return null
  const [{ data: parts }, { data: fulfillment }, { data: events }, { data: disputes }, { data: refunds }, { data: packet }, { data: qc }] =
    await Promise.all([
      db.from("merch_order_parts").select("id,part_key,payer_label,amount_idr,status,checkout_url,paid_at,payer_user_id,created_at").eq("order_id", orderId).order("created_at"),
      db.from("merch_fulfillments").select("production_state,proof_approved_at,carrier,tracking_no,shipped_at,delivered_at,updated_at,decision,decision_due_at,ready_on,promised_on,promised_days,buyer_choice_sent_at,buyer_choice,cancelled_at").eq("order_id", orderId).maybeSingle(),
      db.from("merch_fulfillment_events").select("from_state,to_state,actor_role,note,created_at").eq("order_id", orderId).order("created_at"),
      db.from("merch_disputes").select("id,reason,detail,status,resolution,created_at,resolved_at").eq("order_id", orderId).order("created_at", { ascending: false }),
      db.from("merch_refunds").select("id,amount_idr,reason,status,created_at,decided_at,processed_at").eq("order_id", orderId).order("created_at", { ascending: false }),
      db.from("merch_production_packets").select("order_id,checksum,blocked_reason,generated_at").eq("order_id", orderId).maybeSingle(),
      db.from("merch_qc_checks").select("check_key,passed,note,checked_at").eq("order_id", orderId),
    ])
  const snap = order.snapshot || {}
  const spec = snap.design || snap
  const design = {
    product: spec.product, template: spec.template, colors: spec.colors, font: spec.font,
    collar: spec.collar, sleeve: spec.sleeve, name: spec.name, number: spec.number,
    position: spec.position, logo: null, qty: spec.qty, size: spec.size,
    art: spec.art || null,
  }
  const canSeeAll = isBuyer
  const sf: any = fulfillment
  const { data: delays } = isBuyer
    ? await db.from("merch_delays").select("id,reason,new_ready_on,status,created_at").eq("order_id", orderId).order("created_at", { ascending: false }).limit(5)
    : { data: [] as any[] }
  // Pesanan susulan satuan: boleh selama mitra sudah menerima; tambahan biaya bila lewat batas hari (angka dari pengaturan admin).
  const rules = await loadSettings()
  let followup: Record<string, unknown> | null = null
  if (isBuyer && order.state === "paid" && sf?.decision === "accepted" && !sf.cancelled_at && sf.production_state !== "delivered" && !order.followup_of) {
    const { data: decidedRow } = await db.from("merch_fulfillments").select("decided_at").eq("order_id", orderId).maybeSingle()
    const decidedAt = decidedRow?.decided_at ? new Date(decidedRow.decided_at).getTime() : Date.now()
    const freeUntil = new Date(decidedAt + rules.followup_free_days * 86_400_000)
    followup = { free_until: freeUntil.toISOString(), surcharge_pct: Date.now() <= freeUntil.getTime() ? 0 : rules.followup_surcharge_pct }
  }
  const progress = progressOf(sf, order.state === "paid")
  return {
    id: order.id, kind: order.kind, state: order.state, total_idr: Number(order.total_idr),
    viewer: { is_buyer: isBuyer, is_payer: isPayer },
    subtotal_idr: Number(order.subtotal_idr ?? 0), shipping_idr: Number(order.shipping_idr ?? 0),
    sponsor_idr: Number(order.sponsor_idr ?? 0), refunded_idr: Number(order.refunded_idr ?? 0),
    invoice: order.invoice, checkout_url: order.checkout_url,
    quote_expires_at: order.quote_expires_at, created_at: order.created_at, paid_at: order.paid_at,
    design_id: order.design_id, team_id: order.team_id,
    product: design.product, qty: spec.qty || order.snapshot?.qty,
    unit_idr: spec.pricing?.unit_idr || order.snapshot?.unit,
    design_preview: design,
    shipping: spec.shipping || null,
    vendor: spec.vendor || null,
    sponsor: spec.sponsor || null,
    size: spec.size || null,
    shipping_contact: { name: order.ship_name || "", phone: order.ship_phone || "", address: order.ship_address || "" },
    parts: (parts || []).map((p: any) => ({
      id: p.id, part_key: canSeeAll || p.payer_user_id === userId ? p.part_key : "Porsi lain",
      payer_label: canSeeAll || p.payer_user_id === userId ? p.payer_label : "Pembayar lain",
      amount_idr: Number(p.amount_idr), status: p.status,
      checkout_url: p.payer_user_id === userId || (isBuyer && p.payer_user_id == null) ? p.checkout_url : null,
      paid_at: p.paid_at, mine: p.payer_user_id === userId, payable: p.payer_user_id === userId || (isBuyer && p.payer_user_id == null),
    })),
    fulfillment: fulfillment || null,
    progress, delays: delays || [], followup,
    can_cancel: isBuyer && order.state === "paid" && Number(order.refunded_idr || 0) === 0 && !sf?.cancelled_at && canCancel(sf),
    needed_by: order.needed_by || null, rush_idr: Number(order.rush_idr || 0), surcharge_idr: Number(order.surcharge_idr || 0),
    events: canSeeAll ? events || [] : [],
    disputes: canSeeAll ? disputes || [] : [],
    refunds: canSeeAll ? refunds || [] : [],
    proofs: packet ? { checksum: packet.checksum, blocked_reason: packet.blocked_reason, generated_at: packet.generated_at } : null,
    qc: qc || [],
  }
}
