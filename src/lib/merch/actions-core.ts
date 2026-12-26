import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { randomBytes, createHash } from "node:crypto"
import { allowRate, audit, fail, isUuid, json, readJson, sameOrigin } from "./http"
import { sessionContext, grantRole } from "./roles"
import { validateDesignFields, buildQuote, smartMatch } from "./pricing"
import { buyerCancel, buyerChoose, buyerDelayDecide } from "./partner-flow"
import { generateProductionPacket, parseAdvanceError, QC_KEYS } from "./production"
import { createOrderFromQuote } from "./orders"
import { artOrderBlocked } from "./art-orders"

/** Angka internal yang tidak pernah dikirim ke pembeli: biaya mitra, bagian mitra, markup, dan bagian Stadione. */
export const INTERNAL_PRICING = ["cost_idr", "partner_unit_idr", "partner_goods_idr", "platform_idr", "markup_pct", "price_source"] as const

export async function handleQuote(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const client = await createClient()
  const { data } = await client.auth.getUser()
  const user = data.user
  if (!user?.email || !user.email_confirmed_at) return fail(401, "Masuk dengan akun terverifikasi")
  if (!(await allowRate(`quote:${user.id}`, 90, 300))) return fail(429, "Terlalu banyak permintaan harga")
  const parsed = await readJson(req, 16384)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  const allowed = ["kind", "product", "template", "colors", "font", "collar", "sleeve", "name", "number", "position",
    "qty", "size", "zone", "slotId", "shippingRateId", "designId", "designRevision", "teamId", "storeSlug",
    "storeProductId", "sponsorProposalId", "reorderOf", "design", "approvalHash", "roster", "destination", "rushDays", "negotiationId", "neededBy", "followupOf", "item", "package", "extras", "pickup"]
  if (Object.keys(input).some(k => !allowed.includes(k))) return fail(400, "Field tidak dikenal")
  const result = await buildQuote(user.id, input)
  if (!result.ok) {
    return fail(result.status, result.error, {
      ...(result.details ? { details: result.details } : {}),
      ...(result.approval_hash ? { approval_hash: result.approval_hash } : {}),
    })
  }
  const q = result.quote
  const spec = q.spec ? JSON.parse(JSON.stringify(q.spec)) : q.spec
  if (spec?.pricing) for (const k of INTERNAL_PRICING) delete spec.pricing[k]
  if (spec?.parts) spec.parts = spec.parts.map((p: any) => ({
    part_key: p.part_key, payer_label: p.payer_label, amount_idr: p.amount_idr,
  }))
  return json({
    ok: true,
    approval_hash: result.approval_hash,
    quote: {
      id: q.id, kind: q.kind, design_id: q.design_id, design_revision: q.design_revision,
      team_id: q.team_id, qty: q.qty, unit_idr: q.unit_idr, subtotal_idr: q.subtotal_idr,
      discount_idr: q.discount_idr, shipping_idr: q.shipping_idr, sponsor_idr: q.sponsor_idr,
      rush_idr: q.rush_idr ?? 0, surcharge_idr: q.surcharge_idr ?? 0, promised_days: q.promised_days ?? null,
      total_idr: q.total_idr, parts: q.parts || spec.parts, spec, spec_hash: q.spec_hash,
      expires_at: q.expires_at, status: q.status, vendor: q.vendor,
      shipping_label: q.shipping_label, etc_min_days: q.etc_min_days, etc_max_days: q.etc_max_days,
    },
  })
}

export async function handleQuoteToOrder(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk dengan akun terverifikasi")
  if (!(await allowRate(`order:${ctx.user.id}`, 30, 300))) return fail(429, "Terlalu banyak permintaan pesanan")
  const parsed = await readJson(req, 8192)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  if (Object.keys(input).some(k => !["quoteId", "shipping"].includes(k))) return fail(400, "Field tidak dikenal")
  if (typeof input.quoteId !== "string" || !isUuid(input.quoteId)) return fail(400, "quoteId tidak valid")
  let shipping: { name: string; phone: string; address: string } | undefined
  if (input.shipping != null) {
    if (typeof input.shipping !== "object" || Array.isArray(input.shipping)) return fail(400, "Data pengiriman tidak valid")
    const sh = input.shipping as Record<string, unknown>
    if (Object.keys(sh).some(k => !["name", "phone", "address"].includes(k))) return fail(400, "Field pengiriman tidak dikenal")
    const name = String(sh.name ?? "").trim()
    const phone = String(sh.phone ?? "").replace(/[^0-9+]/g, "")
    const address = String(sh.address ?? "").trim()
    if (name.length < 2 || name.length > 80) return fail(400, "Nama penerima 2-80 karakter")
    if (!/^\+?[0-9]{8,16}$/.test(phone)) return fail(400, "Nomor WhatsApp 8-16 digit")
    if (address.length < 10 || address.length > 300) return fail(400, "Alamat lengkap 10-300 karakter")
    shipping = { name, phone, address }
  }
  const result = await createOrderFromQuote(ctx.user.id, input.quoteId, shipping)
  if (!result.ok) return fail(result.status, result.error)
  return json({ ok: true, orderId: result.orderId, existing: result.existing })
}

/** Owner-scoped quote preview used by the checkout page. */
export async function handleQuoteGet(id: string) {
  if (!isUuid(id)) return fail(400, "Penawaran tidak valid")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const db = createAdminClient()
  const { data: q } = await db.from("merch_quotes").select("*").eq("id", id).maybeSingle()
  if (!q || q.buyer_id !== ctx.user.id) return fail(404, "Penawaran tidak ditemukan")
  const spec = q.spec || {}
  if (spec?.pricing) for (const k of INTERNAL_PRICING) delete spec.pricing[k]
  return json({
    ok: true,
    quote: {
      id: q.id, kind: q.kind, design_id: q.design_id, design_revision: q.design_revision,
      team_id: q.team_id, qty: q.qty, unit_idr: q.unit_idr, subtotal_idr: q.subtotal_idr,
      discount_idr: q.discount_idr, shipping_idr: q.shipping_idr, sponsor_idr: q.sponsor_idr,
      rush_idr: q.rush_idr ?? 0, surcharge_idr: q.surcharge_idr ?? 0, promised_days: q.promised_days ?? null,
      total_idr: q.total_idr, parts: (q.parts || []).map((p: any) => ({
        part_key: p.part_key, payer_label: p.payer_label, amount_idr: p.amount_idr,
      })),
      status: q.status, expires_at: q.expires_at, created_at: q.created_at, spec,
    },
  })
}

// ---------------------------------------------------------------------------
// Buyer order actions
// ---------------------------------------------------------------------------
export async function handleOrderAction(req: Request, orderId: string) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  if (!isUuid(orderId)) return fail(400, "Pesanan tidak valid")
  if (!(await allowRate(`orderact:${ctx.user.id}`, 40, 300))) return fail(429, "Terlalu banyak aksi")
  const parsed = await readJson(req, 4096)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  const action = String(input.action || "")
  const db = createAdminClient()
  const { data: order } = await db.from("merch_orders").select("*").eq("id", orderId).maybeSingle()
  if (!order) return fail(404, "Pesanan tidak ditemukan")
  if (order.buyer_id !== ctx.user.id) return fail(404, "Pesanan tidak ditemukan")

  if (action === "choose") return buyerChoose(ctx.user.id, orderId, input.choice)
  if (action === "delay_decide") return buyerDelayDecide(ctx.user.id, input)
  if (action === "cancel_order") return buyerCancel(ctx.user.id, orderId)
  if (action === "proof_approve") {
    if (order.state !== "paid") return fail(409, "Pesanan belum lunas")
    const packet = await generateProductionPacket(orderId, ctx.user.id)
    if (!packet.ok) return fail(packet.status, packet.error)
    const { data: f } = await db.from("merch_fulfillments").select("order_id,production_state").eq("order_id", orderId).maybeSingle()
    if (!f) return fail(409, "Fulfillment belum siap")
    if (!["accepted", "qc_failed"].includes(f.production_state)) return fail(409, "Proof tidak dapat diubah pada status ini")
    const { error } = await db.from("merch_fulfillments").update({
      proof_approved_at: new Date().toISOString(), proof_approved_by: ctx.user.id, updated_at: new Date().toISOString(),
    }).eq("order_id", orderId)
    if (error) return fail(500, "Gagal menyetujui proof")
    await audit(ctx.user.id, "buyer", "proof_approve", "merch_orders", orderId, {
      blocked_reason: packet.blocked_reason,
    })
    return json({ ok: true, blocked_reason: packet.blocked_reason, checksum: packet.checksum })
  }
  if (action === "dispute_open") {
    if (order.state !== "paid") return fail(409, "Sengketa hanya untuk pesanan lunas")
    const reason = String(input.reason || "")
    if (!["Ukuran tidak sesuai", "Salah cetak", "Terlambat", "Barang rusak", "Lainnya"].includes(reason)) {
      return fail(400, "Alasan sengketa tidak valid")
    }
    const { data, error } = await db.rpc("merch_dispute_open", {
      p_order: orderId, p_actor: ctx.user.id, p_reason: reason,
      p_detail: String(input.detail || "").slice(0, 1000),
    })
    if (error) return fail(/open|unique/i.test(error.message) ? 409 : 500, /unique|open/i.test(error.message) ? "Sengketa sudah terbuka" : "Gagal membuka sengketa")
    return json({ ok: true, disputeId: data }, 201)
  }
  if (action === "refund_request") {
    if (order.state !== "paid") return fail(409, "Pesanan belum lunas")
    const amount = Number(input.amount_idr)
    const reason = String(input.reason || "").trim()
    if (!Number.isSafeInteger(amount) || amount < 1) return fail(400, "Nominal refund tidak valid")
    if (amount > Number(order.total_idr) - Number(order.refunded_idr)) return fail(409, "Nominal melebihi sisa pembayaran")
    if (reason.length < 3 || reason.length > 500) return fail(400, "Alasan refund 3-500 karakter")
    const key = typeof input.idempotencyKey === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(input.idempotencyKey)
      ? `req:${orderId}:${input.idempotencyKey}` : null
    if (key) {
      const { data: existing } = await db.from("merch_refunds").select("id,status").eq("idempotency_key", key).maybeSingle()
      if (existing) return json({ ok: true, refundId: existing.id, status: existing.status, existing: true })
    }
    const { data: created, error } = await db.from("merch_refunds").insert({
      order_id: orderId, amount_idr: amount, reason, status: "requested",
      requested_by: ctx.user.id, idempotency_key: key,
    }).select("id,status").maybeSingle()
    if (error || !created) return fail(409, "Permintaan refund gagal")
    await audit(ctx.user.id, "buyer", "refund_request", "merch_refunds", created.id, { order_id: orderId, amount })
    return json({ ok: true, refundId: created.id, status: created.status }, 201)
  }
  if (action === "proof_attach") {
    if (typeof input.assetId !== "string" || !isUuid(input.assetId)) return fail(400, "Aset proof tidak valid")
    const { data: asset } = await db.from("merch_assets").select("id,owner_id,kind").eq("id", input.assetId).maybeSingle()
    if (!asset || asset.owner_id !== ctx.user.id || asset.kind !== "proof_image") return fail(403, "Aset proof tidak tersedia")
    const { error } = await db.from("merch_fulfillments").update({ proof_asset_id: asset.id, updated_at: new Date().toISOString() })
      .eq("order_id", orderId)
    if (error) return fail(500, "Gagal melampirkan proof")
    return json({ ok: true })
  }
  return fail(400, "Aksi tidak dikenal")
}

// ---------------------------------------------------------------------------
// Team APIs (owner)
// ---------------------------------------------------------------------------
function inviteToken() {
  return randomBytes(24).toString("hex")
}
function hashInvite(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

export async function handleTeamCreate(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk untuk membuat tim")
  if (!(await allowRate(`team:${ctx.user.id}`, 20, 300))) return fail(429, "Terlalu banyak pembuatan tim")
  const parsed = await readJson(req, 8192)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  const allowed = ["name", "designId", "product", "template", "colors", "font", "collar", "sleeve", "targetQty", "payerMode"]
  if (Object.keys(input).some(k => !allowed.includes(k))) return fail(400, "Field tidak dikenal")
  const target = Number(input.targetQty)
  if (!Number.isInteger(target) || target < 1 || target > 10000) return fail(400, "Target jumlah 1-10000 pcs")
  const payerMode = String(input.payerMode || "Ketua")
  if (!["Ketua", "Anggota", "Sponsor"].includes(payerMode)) return fail(400, "Metode pembayar tidak valid")
  const db = createAdminClient()
  let design: any = null
  if (input.designId) {
    if (!isUuid(input.designId)) return fail(400, "Desain tidak valid")
    const { data } = await db.from("merch_designs").select("*").eq("id", input.designId).maybeSingle()
    if (!data || data.owner_id !== ctx.user.id) return fail(403, "Desain bukan milik akun ini")
    design = data
  }
  const raw = design
    ? { product: design.product, template: design.template, colors: design.colors, font: design.font, collar: design.collar, sleeve: design.sleeve }
    : { product: input.product, template: input.template, colors: input.colors, font: input.font, collar: input.collar, sleeve: input.sleeve }
  const v = validateDesignFields({ ...raw, name: "", number: "", position: 0 })
  if (v.errors.length) return fail(400, v.errors[0])
  const token = inviteToken()
  const expires = new Date(Date.now() + 72 * 3600_000).toISOString()
  const { data: team, error } = await db.from("merch_teams").insert({
    owner_id: ctx.user.id, design_id: design?.id ?? null,
    name: String(input.name || "Tim tanpa nama").trim().slice(0, 80) || "Tim tanpa nama",
    product: v.value.product, template: v.value.template, colors: v.value.colors,
    font: v.value.font, collar: v.value.collar, sleeve: v.value.sleeve,
    target_qty: target, payer_mode: payerMode,
    invite_token_hash: hashInvite(token), token_expires_at: expires,
  }).select("*").maybeSingle()
  if (error || !team) return fail(500, "Gagal membuat tim")
  await grantRole(ctx.user.id, "buyer", null, null)
  await audit(ctx.user.id, "buyer", "team_create", "merch_teams", team.id, { target, payerMode })
  return json({ ok: true, team: publicTeam(team), inviteToken: token }, 201)
}

/** Tampilan studio baru milik desain tim; tim lama atau tanpa desain menghasilkan null. */
async function teamArt(db: ReturnType<typeof createAdminClient>, designId: string | null) {
  if (!designId) return null
  const { data } = await db.from("merch_designs").select("art").eq("id", designId).maybeSingle()
  return data?.art ?? null
}

function publicTeam(team: any) {
  return {
    id: team.id, name: team.name, owner_id: team.owner_id, design_id: team.design_id,
    product: team.product, template: team.template, colors: team.colors,
    font: team.font, collar: team.collar, sleeve: team.sleeve,
    target_qty: team.target_qty, payer_mode: team.payer_mode, locked: team.locked,
    approval_hash: team.approval_hash, approved_at: team.approved_at,
    token_expires_at: team.token_expires_at, token_revoked_at: team.token_revoked_at,
    created_at: team.created_at,
  }
}

export async function handleTeamGet(teamId: string, userId: string, isAdmin = false) {
  if (!isUuid(teamId)) return fail(400, "Tim tidak valid")
  const db = createAdminClient()
  const { data: team } = await db.from("merch_teams").select("*").eq("id", teamId).maybeSingle()
  if (!team) return fail(404, "Tim tidak ditemukan")
  if (team.owner_id !== userId && !isAdmin) return fail(404, "Tim tidak ditemukan")
  const { data: members } = await db.from("merch_team_members")
    .select("id,display_name,number,size,qty,paid,joined_at,user_id").eq("team_id", teamId).order("joined_at")
  const { data: orders } = await db.from("merch_orders").select("id,state,total_idr,created_at")
    .eq("team_id", teamId).order("created_at", { ascending: false }).limit(10)
  let proposals: any[] = []
  if (team.owner_id === userId) {
    const { data: props } = await db.from("merch_sponsor_proposals")
      .select("id,sponsor_id,team_id,placement,subsidy_idr,note,status,order_id,created_at")
      .eq("team_id", teamId).eq("status", "approved").is("order_id", null).order("created_at", { ascending: false }).limit(20)
    const sponsorIds = [...new Set((props || []).map((p: any) => p.sponsor_id))]
    const { data: sps } = sponsorIds.length
      ? await db.from("merch_sponsors").select("id,org_name,status").in("id", sponsorIds)
      : { data: [] as any[] }
    const smap = new Map(((sps || []) as any[]).map(s => [s.id, s]))
    proposals = (props || []).map((p: any) => ({
      id: p.id, placement: p.placement, subsidy_idr: Number(p.subsidy_idr),
      note: p.note || "", org_name: (smap.get(p.sponsor_id) as any)?.org_name || "Sponsor",
    }))
  }
  const art = await teamArt(db, team.design_id)
  return json({ ok: true, team: { ...publicTeam(team), art }, orders_closed: artOrderBlocked({ art }), members: members || [], orders: orders || [], proposals })
}

export async function handleTeamPatch(req: Request, teamId: string) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  if (!isUuid(teamId)) return fail(400, "Tim tidak valid")
  if (!(await allowRate(`teamact:${ctx.user.id}`, 60, 300))) return fail(429, "Terlalu banyak aksi tim")
  const parsed = await readJson(req, 8192)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  const op = String(input.op || "")
  const db = createAdminClient()
  const { data: team } = await db.from("merch_teams").select("*").eq("id", teamId).maybeSingle()
  if (!team) return fail(404, "Tim tidak ditemukan")
  if (team.owner_id !== ctx.user.id) return fail(404, "Tim tidak ditemukan")
  const { data: members } = await db.from("merch_team_members").select("*").eq("team_id", teamId).order("joined_at")
  const roster = (members || []) as any[]
  const sum = roster.reduce((s, m) => s + Number(m.qty), 0)

  if (op === "update") {
    if (team.locked) return fail(409, "Daftar tim terkunci")
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString(), approval_hash: null, approved_at: null }
    if (typeof input.name === "string") patch.name = input.name.trim().slice(0, 80) || team.name
    if (typeof input.payerMode === "string") {
      if (!["Ketua", "Anggota", "Sponsor"].includes(input.payerMode)) return fail(400, "Metode pembayar tidak valid")
      patch.payer_mode = input.payerMode
    }
    if (input.designId !== undefined) {
      if (input.designId === null) patch.design_id = null
      else if (isUuid(input.designId)) {
        const { data: d } = await db.from("merch_designs").select("*").eq("id", input.designId).maybeSingle()
        if (!d || d.owner_id !== ctx.user.id) return fail(403, "Desain bukan milik akun ini")
        Object.assign(patch, {
          design_id: d.id, product: d.product, template: d.template, colors: d.colors,
          font: d.font, collar: d.collar, sleeve: d.sleeve,
        })
      } else return fail(400, "Desain tidak valid")
    }
    if (input.targetQty !== undefined) {
      const target = Number(input.targetQty)
      if (!Number.isInteger(target) || target < 1 || target > 10000) return fail(400, "Target jumlah 1-10000 pcs")
      if (target < sum) return fail(409, `Target di bawah total anggota (${sum} pcs)`)
      patch.target_qty = target
    }
    const { error } = await db.from("merch_teams").update(patch).eq("id", teamId)
    if (error) return fail(500, "Gagal memperbarui tim")
    return json({ ok: true })
  }
  if (op === "lock") {
    if (team.locked) return json({ ok: true, locked: true })
    if (!roster.length) return fail(409, "Tambah anggota sebelum mengunci")
    if (sum > Number(team.target_qty)) return fail(409, "Melebihi target")
    const { error } = await db.from("merch_teams").update({ locked: true, updated_at: new Date().toISOString() })
      .eq("id", teamId).eq("locked", false)
    if (error) return fail(500, "Gagal mengunci tim")
    return json({ ok: true, locked: true, totalQty: sum })
  }
  if (op === "unlock") {
    const { data: paidOrder } = await db.from("merch_orders").select("id,state")
      .eq("team_id", teamId).in("state", ["paid", "pending", "creating"]).limit(1).maybeSingle()
    if (paidOrder) return fail(409, "Tidak dapat membuka kunci setelah pembayaran dimulai")
    const { error } = await db.from("merch_teams").update({
      locked: false, approval_hash: null, approved_at: null, updated_at: new Date().toISOString(),
    }).eq("id", teamId)
    if (error) return fail(500, "Gagal membuka kunci")
    await audit(ctx.user.id, "buyer", "team_unlock", "merch_teams", teamId)
    return json({ ok: true, locked: false })
  }
  if (op === "rotate" || op === "revoke") {
    if (op === "revoke") {
      const { error } = await db.from("merch_teams").update({
        token_revoked_at: new Date().toISOString(), invite_token_hash: null,
        updated_at: new Date().toISOString(),
      }).eq("id", teamId)
      if (error) return fail(500, "Gagal mencabut tautan")
      await audit(ctx.user.id, "buyer", "invite_revoke", "merch_teams", teamId)
      return json({ ok: true, revoked: true })
    }
    const token = inviteToken()
    const expires = new Date(Date.now() + 72 * 3600_000).toISOString()
    const { error } = await db.from("merch_teams").update({
      invite_token_hash: hashInvite(token), token_expires_at: expires,
      token_revoked_at: null, updated_at: new Date().toISOString(),
    }).eq("id", teamId)
    if (error) return fail(500, "Gagal membuat tautan undangan")
    await audit(ctx.user.id, "buyer", "invite_rotate", "merch_teams", teamId)
    return json({ ok: true, inviteToken: token, expires_at: expires })
  }
  if (op === "approve") {
    if (!team.locked) return fail(409, "Kunci daftar tim terlebih dahulu")
    if (!roster.length) return fail(409, "Tim belum punya anggota")
    if (input.payerMode) {
      // allow changing payer mode before approval
      if (!["Ketua", "Anggota", "Sponsor"].includes(String(input.payerMode))) return fail(400, "Pembayar tidak valid")
      await db.from("merch_teams").update({ payer_mode: input.payerMode }).eq("id", teamId)
      team.payer_mode = input.payerMode
    }
    const probe = await buildQuote(ctx.user.id, {
      kind: "team", teamId, qty: sum, zone: String(input.zone || "DIY"),
      slotId: input.slotId, shippingRateId: input.shippingRateId,
      sponsorProposalId: input.sponsorProposalId, rushDays: input.rushDays, negotiationId: input.negotiationId,
    }, { internalProbe: true })
    if (!probe.ok) return fail(probe.status, probe.error)
    const hash = probe.approval_hash || ""
    const { error } = await db.from("merch_teams").update({
      approval_hash: hash, approved_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq("id", teamId)
    if (error) return fail(500, "Gagal menyimpan persetujuan")
    await audit(ctx.user.id, "buyer", "team_approve", "merch_teams", teamId, { approval_hash: hash })
    return json({ ok: true, approval_hash: hash })
  }
  return fail(400, "Operasi tim tidak dikenal")
}

export async function handleTeamAddMember(req: Request, teamId: string) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  if (!isUuid(teamId)) return fail(400, "Tim tidak valid")
  if (!(await allowRate(`teammember:${ctx.user.id}`, 120, 300))) return fail(429, "Terlalu banyak perubahan roster")
  const parsed = await readJson(req, 8192)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  const db = createAdminClient()
  const { data: team } = await db.from("merch_teams").select("*").eq("id", teamId).maybeSingle()
  if (!team) return fail(404, "Tim tidak ditemukan")
  if (team.owner_id !== ctx.user.id) return fail(404, "Tim tidak ditemukan")
  if (team.locked) return fail(409, "Daftar tim telah dikunci")
  const checked = validateMemberInput(input)
  if (!checked.ok) return fail(400, checked.error)
  const { data: existing } = await db.from("merch_team_members").select("display_name,number,qty").eq("team_id", teamId)
  const list = (existing || []) as any[]
  if (list.some(m => m.display_name.toLowerCase() === checked.value.display_name.toLowerCase())) {
    return fail(409, "Nama sudah ada dalam tim")
  }
  if (checked.value.number && list.some(m => m.number === checked.value.number)) {
    return fail(409, "Nomor sudah digunakan anggota lain")
  }
  const total = list.reduce((s, m) => s + Number(m.qty), 0) + checked.value.qty
  if (total > Number(team.target_qty)) return fail(409, `Melebihi target ${team.target_qty} pcs`)
  const { data: row, error } = await db.from("merch_team_members").insert({
    team_id: teamId, user_id: null, display_name: checked.value.display_name,
    number: checked.value.number || null, size: checked.value.size, qty: checked.value.qty, paid: false,
  }).select("id,display_name,number,size,qty,joined_at").maybeSingle()
  if (error) {
    if (/duplicate|unique/i.test(error.message)) return fail(409, "Nomor atau nama sudah dipakai")
    return fail(500, "Gagal menambah anggota")
  }
  await db.from("merch_teams").update({ approval_hash: null, approved_at: null, updated_at: new Date().toISOString() }).eq("id", teamId)
  return json({ ok: true, member: row, totalQty: total }, 201)
}

function validateMemberInput(input: Record<string, unknown>) {
  const display_name = String(input.display_name ?? input.name ?? "").trim()
  if (!/^[A-Za-z][A-Za-z .'-]{1,11}$/.test(display_name)) return { ok: false as const, error: "Nama 2-12 huruf tanpa angka" }
  let number = String(input.number ?? "").trim()
  if (number && !/^[1-9][0-9]?$/.test(number)) return { ok: false as const, error: "Nomor punggung 1-99" }
  if (!number) number = ""
  const size = String(input.size || "L")
  if (!["XS", "S", "M", "L", "XL", "2XL", "3XL"].includes(size)) return { ok: false as const, error: "Ukuran tidak valid" }
  const qty = Number(input.qty ?? 1)
  if (!Number.isInteger(qty) || qty < 1 || qty > 5) return { ok: false as const, error: "Jumlah per anggota 1-5" }
  return { ok: true as const, value: { display_name, number: number || null, size, qty } }
}

export async function handleTeamRemoveMember(req: Request, teamId: string, memberId: string) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  if (!isUuid(teamId) || !isUuid(memberId)) return fail(400, "Data tidak valid")
  if (!(await allowRate(`teammember:${ctx.user.id}`, 120, 300))) return fail(429, "Terlalu banyak perubahan roster")
  const db = createAdminClient()
  const { data: team } = await db.from("merch_teams").select("id,owner_id,locked").eq("id", teamId).maybeSingle()
  if (!team || team.owner_id !== ctx.user.id) return fail(404, "Tim tidak ditemukan")
  if (team.locked) return fail(409, "Daftar tim telah dikunci")
  const { error } = await db.from("merch_team_members").delete().eq("team_id", teamId).eq("id", memberId)
  if (error) return fail(500, "Gagal menghapus anggota")
  await db.from("merch_teams").update({ approval_hash: null, approved_at: null, updated_at: new Date().toISOString() }).eq("id", teamId)
  return json({ ok: true })
}

// ---------------------------------------------------------------------------
// Join by invite token
// ---------------------------------------------------------------------------
type TeamLookup = { error: 404 | 410 } | { team: any }

async function teamByToken(token: string): Promise<TeamLookup> {
  if (!/^[a-f0-9]{48}$/.test(token)) return { error: 404 }
  const db = createAdminClient()
  const { data: team } = await db.from("merch_teams").select("*")
    .is("token_revoked_at", null).eq("invite_token_hash", hashInvite(token)).maybeSingle()
  if (!team) return { error: 404 }
  if (team.token_revoked_at || !team.token_expires_at || new Date(team.token_expires_at).getTime() <= Date.now()) {
    return { error: 410 }
  }
  return { team }
}

export async function handleJoinGet(token: string) {
  const res = await teamByToken(token)
  if ("error" in res) return fail(res.error, res.error === 410 ? "Undangan kedaluwarsa atau dicabut" : "Undangan tidak ditemukan")
  const team = res.team
  const db = createAdminClient()
  const { data: members } = await db.from("merch_team_members")
    .select("display_name,number,size,qty").eq("team_id", team.id).order("joined_at")
  return json({
    ok: true,
    team: {
      id: team.id, name: team.name, product: team.product, template: team.template,
      colors: team.colors, font: team.font, collar: team.collar, sleeve: team.sleeve,
      art: await teamArt(db, team.design_id),
      target_qty: team.target_qty, locked: team.locked, payer_mode: team.payer_mode,
      expires_at: team.token_expires_at,
      has_name_number: !["Topi", "Tote bag"].includes(team.product),
    },
    roster: (members || []).map((m: any) => ({
      name: m.display_name, number: m.number, size: m.size, qty: Number(m.qty),
    })),
  })
}

export async function handleJoinPost(req: Request, token: string) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk untuk bergabung ke tim")
  if (!(await allowRate(`join:${ctx.user.id}`, 30, 300))) return fail(429, "Terlalu banyak percobaan bergabung")
  const res = await teamByToken(token)
  if ("error" in res) return fail(res.error, res.error === 410 ? "Undangan kedaluwarsa atau dicabut" : "Undangan tidak ditemukan")
  const team = res.team
  if (team.locked) return fail(409, "Daftar tim telah dikunci")
  const parsed = await readJson(req, 4096)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  const checked = validateMemberInput(input)
  if (!checked.ok) return fail(400, checked.error)
  if (["Topi", "Tote bag"].includes(team.product)) checked.value.number = null
  const db = createAdminClient()
  const { data: existing } = await db.from("merch_team_members")
    .select("display_name,number,qty,user_id").eq("team_id", team.id)
  const list = (existing || []) as any[]
  if (list.some(m => m.user_id === ctx.user.id)) return fail(409, "Akun ini sudah terdaftar di tim")
  if (list.some(m => m.display_name.toLowerCase() === checked.value.display_name.toLowerCase())) {
    return fail(409, "Nama sudah dipakai anggota lain")
  }
  if (checked.value.number && list.some(m => m.number === checked.value.number)) {
    return fail(409, "Nomor baru saja diambil anggota lain")
  }
  const total = list.reduce((s, m) => s + Number(m.qty), 0) + checked.value.qty
  if (total > Number(team.target_qty)) return fail(409, "Kuota tim tidak mencukupi")
  const { data: row, error } = await db.from("merch_team_members").insert({
    team_id: team.id, user_id: ctx.user.id, display_name: checked.value.display_name,
    number: checked.value.number || null, size: checked.value.size, qty: checked.value.qty, paid: false,
  }).select("display_name,number,size,qty").maybeSingle()
  if (error || !row) {
    if (error && /duplicate|unique/i.test(error.message)) return fail(409, "Nomor atau nama baru saja dipakai")
    return fail(500, "Gagal bergabung ke tim")
  }
  // Roster changed after any approval: approval is invalidated for new quote.
  await db.from("merch_teams").update({ approval_hash: null, approved_at: null, updated_at: new Date().toISOString() }).eq("id", team.id)
  await audit(ctx.user.id, "buyer", "team_join", "merch_teams", team.id)
  return json({ ok: true, member: { ...row, name: row.display_name }, totalQty: total }, 201)
}

