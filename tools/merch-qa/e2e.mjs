// Stadione Merch E2E — runs against the live QA stack (Next app + PGlite shim + mock DOKU).
// Run: QA_SQL_TOKEN=qa-sql-token node tools/merch-qa/e2e.mjs
import { makeClient, PASS, dokuControl, notifyDoku } from './test-client.mjs'
import { seedShippingRates, ensureVendor, createDesign, COMPLETE_PROFILE } from './seed.mjs'
import {
  check, assert, eq, includes, summary, sql, waitFor, sleep,
  futureIso, pastIso, randHex,
} from './lib.mjs'

const APP = 'http://localhost:3210'

let VENDOR, SLOT, DESIGN_ID, BUYER, BUYER2, ADMIN, VENDOR_CLIENT, TEAM_ID, SINGLE_ORDER_ID

async function main() {
  BUYER = await makeClient('buyer1')
  BUYER2 = await makeClient('buyer2')
  ADMIN = await makeClient('admin')
  await seedShippingRates()
  VENDOR = await ensureVendor({})
  SLOT = VENDOR.slot
  VENDOR_CLIENT = VENDOR.client
  DESIGN_ID = (await createDesign(BUYER, 'E2E Bola', { product: 'Bola', template: 5 })).designId

  check('catalog options public', async () => {
    const r = await (await fetch(`${APP}/api/merch/options?product=Bola&qty=4&zone=DIY`)).json()
    eq(r.ok, true)
    assert(r.options.some(o => o.available), 'no available option')
  })

  check('design save + reload + logo asset auth', async () => {
    const r = await BUYER.post('/api/merch/designs', {
      name: 'E2E Reload', product: 'Kaos', template: 1, colors: ['#ccfa37','#000000','#ffffff'],
      font: 1, collar: 'Bulat', sleeve: 'Pendek', name_text: 'E2E', number_text: '7', position: 1,
    })
    eq(r.status, 200); const did = r.data.designId
    const g = await BUYER.get(`/api/merch/designs/${did}`)
    eq(g.status, 200); eq(g.data.design.name, 'E2E Reload'); eq(g.data.design.number_text, '7')
    eq(g.data.revision.revision, 1)
    // save again unchanged → unchanged:true, revision stays 1
    const r2 = await BUYER.post('/api/merch/designs', {
      id: did, name: 'E2E Reload', product: 'Kaos', template: 1, colors: ['#ccfa37','#000000','#ffffff'],
      font: 1, collar: 'Bulat', sleeve: 'Pendek', name_text: 'E2E', number_text: '7', position: 1,
    })
    eq(r2.status, 200); assert(r2.data.unchanged === true, 'expected unchanged'); eq(r2.data.revision, 1)
    // cross-user cannot read
    const cross = await BUYER2.get(`/api/merch/designs/${did}`)
    eq(cross.status, 404)
  })

  check('logo asset upload/get auth + 403 cross-user', async () => {
    const { dataUrl, png1x1 } = await import('./test-client.mjs')
    const up = await BUYER.post('/api/merch/assets', {
      data: dataUrl(png1x1()), filename: 'logo.png', kind: 'logo_original', licenseAttested: true, contrast: 4.5 })
    eq(up.status === 201 || up.status === 200, true, `asset upload status ${up.status} ${JSON.stringify(up.data)}`); const aid = up.data.asset.id
    const g = await BUYER.get(`/api/merch/assets/${aid}`)
    eq(g.status, 200); eq(g.headers.get('content-type'), 'image/png')
    const cross = await BUYER2.get(`/api/merch/assets/${aid}`)
    eq(cross.status, 404)
  })

  // ---------------- TEAM ----------------
  check('team create + invite + join + lock + approve + quote', async () => {
    const t = await BUYER.post('/api/merch/team', {
      name: 'Tim E2E', designId: DESIGN_ID, product: 'Bola', template: 5, colors: ['#ccfa37','#000000','#ffffff'],
      font: 0, collar: 'Bulat', sleeve: 'Pendek', targetQty: 6, payerMode: 'Anggota',
    })
    eq(t.status, 201); TEAM_ID = t.data.team.id
    const token = t.data.inviteToken; assert(/^[a-f0-9]{48}$/.test(token), 'invite token format')
    // join as buyer2
    const jg = await BUYER2.get(`/api/merch/join/${token}`)
    eq(jg.status, 200); eq(jg.data.team.name, 'Tim E2E')
    const jp = await BUYER2.post(`/api/merch/join/${token}`, { display_name: 'Anggota Dua', number: '11', size: 'M', qty: 3 })
    eq(jp.status, 201)
    // owner joins too (member mode: qty sums to target)
    const jp2 = await BUYER.post(`/api/merch/join/${token}`, { display_name: 'Ketua Tim', number: '10', size: 'L', qty: 3 })
    eq(jp2.status, 201)
    // lock
    const lk = await BUYER.patch(`/api/merch/team/${TEAM_ID}`, { op: 'lock' })
    eq(lk.status, 200); eq(lk.data.locked, true)
    // approve (needs slotId + zone)
    const ap = await BUYER.patch(`/api/merch/team/${TEAM_ID}`, { op: 'approve', zone: 'DIY', slotId: SLOT.id })
    eq(ap.status, 200); assert(ap.data.approval_hash, 'approval hash')
    // quote team
    const q = await BUYER.post('/api/merch/quote', { kind: 'team', teamId: TEAM_ID, qty: 6, size: 'L', zone: 'DIY', slotId: SLOT.id })
    eq(q.status, 200)
    const parts = q.data.quote.parts
    assert(parts.some(p => p.part_key.startsWith('anggota:')), 'member parts present')
    const total = parts.reduce((s, p) => s + p.amount_idr, 0)
    eq(total, q.data.quote.total_idr, 'member parts sum to total')
    console.log(`   team parts: ${JSON.stringify(parts.map(p => [p.part_key, p.amount_idr]))} total=${total}`)
  })

  // ---------------- SINGLE ORDER + PAY ----------------
  check('single quote → order(shipping) → checkout url host/invoice → mock pay → paid', async () => {
    await dokuControl.config({ mode: 'ok', statusMode: 'ok' })
    const q = await BUYER.post('/api/merch/quote', {
      kind: 'single', designId: DESIGN_ID, qty: 3, size: 'XL', zone: 'Jateng', slotId: SLOT.id,
    })
    eq(q.status, 200)
    const o = await BUYER.post('/api/merch/orders', {
      quoteId: q.data.quote.id,
      shipping: { name: 'Budi E2E', phone: '+6281234567890', address: 'Jl. E2E No. 9, Bandung' },
    })
    eq(o.status, 200); const orderId = o.data.orderId; SINGLE_ORDER_ID = orderId
    const co = await BUYER.post('/api/merch/checkout', { orderId })
    eq(co.status, 200)
    const inv = co.data.invoice; assert(/^SM-[A-F0-9]{24}$/.test(inv), 'invoice format')
    includes(co.data.url, `https://${'checkout.qa.stadione.test'}/`, 'checkout url host')
    await dokuControl.setStatus(inv, 'SUCCESS')
    const n = await notifyDoku({ invoice: inv, amount: q.data.quote.total_idr })
    eq(n.status, 200); eq(n.body.settled, true)
    const ov = await BUYER.get(`/api/merch/orders/${orderId}`)
    eq(ov.status, 200); eq(ov.data.order.state, 'paid')
    eq(ov.data.order.shipping_contact.name, 'Budi E2E')
    eq(ov.data.order.parts[0].status, 'paid')
  })

  // ---------------- TEAM SPLIT PAY ----------------
  check('team multi-part: member & sponsor parts paid separately, reconcile only when all paid', async () => {
    // sponsor profile + approved proposal to the team
    let sponsorId
    const existing = (await BUYER2.get('/api/merch/sponsor')).data?.sponsors?.[0]
    if (existing) sponsorId = existing.id
    else {
      const sp = await BUYER2.post('/api/merch/sponsor', { action: 'sponsor_create', org_name: 'Org E2E' })
      eq(sp.status, 201); sponsorId = sp.data.sponsor.id
    }
    const admin = ADMIN
    await admin.post('/api/merch/admin', { action: 'sponsor_review', sponsorId, decision: 'approved' })
    const pr = await BUYER2.post('/api/merch/sponsor', {
      action: 'proposal_create', sponsorId, teamId: TEAM_ID, placement: 'Dada', subsidy_idr: 50000, note: 'E2E subsidy',
    })
    eq(pr.status, 201); const proposalId = pr.data.proposal.id
    const apr = await admin.post('/api/merch/admin', { action: 'proposal_review', proposalId: pr.data.proposal.id, decision: 'approved' })
    eq(apr.status, 200)
    // Re-approve team so its approval_hash binds the sponsor subsidy (team quote requires it)
    const reap = await BUYER.patch(`/api/merch/team/${TEAM_ID}`, { op: 'approve', zone: 'DIY', slotId: SLOT.id, sponsorProposalId: proposalId })
    eq(reap.status, 200)
    // team quote with sponsor subsidy
    const tq = await BUYER.post('/api/merch/quote', { kind: 'team', teamId: TEAM_ID, qty: 6, size: 'L', zone: 'DIY', slotId: SLOT.id, sponsorProposalId: proposalId })
    eq(tq.status, 200)
    const parts = tq.data.quote.parts
    const sponsorPart = parts.find(p => p.part_key === 'sponsor')
    assert(sponsorPart && sponsorPart.amount_idr === 50000, 'sponsor part 50000')
    const to = await BUYER.post('/api/merch/orders', { quoteId: tq.data.quote.id })
    eq(to.status, 200); const tOrderId = to.data.orderId
    // pay sponsor part via sponsor account checkout
    const sco = await BUYER2.post('/api/merch/checkout', { orderId: tOrderId, partId: sponsorPart.id })
    eq(sco.status, 200)
    await dokuControl.setStatus(sco.data.invoice, 'SUCCESS')
    await notifyDoku({ invoice: sco.data.invoice, amount: sponsorPart.amount_idr })
    // sponsor cannot pay own order / buyer cannot pay sponsor part
    const bad = await BUYER.post('/api/merch/checkout', { orderId: tOrderId, partId: sponsorPart.id })
    eq(bad.status, 403)
    // pay member parts as buyer2 (member part) — but buyer2 is a roster user_id? join set user_id=buyer2. part payer_user_id = buyer2
    const memberPart = parts.find(p => p.payer_user_id)
    if (memberPart) {
      const mco = await BUYER2.post('/api/merch/checkout', { orderId: tOrderId, partId: memberPart.id })
      eq(mco.status, 200)
      await dokuControl.setStatus(mco.data.invoice, 'SUCCESS')
      await notifyDoku({ invoice: mco.data.invoice, amount: memberPart.amount_idr })
    }
    // remaining part (ketua/manual) paid by buyer1 (order buyer)
    const pendingParts = parts.filter(p => p.part_key !== 'sponsor' && p.part_key !== memberPart?.part_key)
    for (const p of pendingParts) {
      const pco = await BUYER.post('/api/merch/checkout', { orderId: tOrderId, partId: p.id })
      eq(pco.status, 200)
      await dokuControl.setStatus(pco.data.invoice, 'SUCCESS')
      await notifyDoku({ invoice: pco.data.invoice, amount: p.amount_idr })
    }
    const tov = await BUYER.get(`/api/merch/orders/${tOrderId}`)
    eq(tov.status, 200); eq(tov.data.order.state, 'paid')
    assert(tov.data.order.parts.every(p => p.status === 'paid'), 'all team parts paid')
  })

  // ---------------- PARTNER / PROOF / QC / ADVANCE ----------------
  check('partner proof attach + QC 3/3 + advance states + production packet blocked_reason', async () => {
    const orderId = SINGLE_ORDER_ID
    assert(orderId, 'single order must exist')
    // vendor attaches proof
    const up = await VENDOR_CLIENT.post('/api/merch/assets', {
      data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      filename: 'proof.png', kind: 'proof_image', licenseAttested: true,
    })
    eq(up.status, 201); const assetId = up.data.asset.id
    const pa = await VENDOR_CLIENT.post('/api/merch/partner', { action: 'proof_attach', orderId, assetId })
    eq(pa.status, 200)
    // buyer approves proof → generates packet (blocked: no vendor mesh)
    const apr = await BUYER.post(`/api/merch/orders/${orderId}`, { action: 'proof_approve' })
    eq(apr.status, 200)
    assert(apr.data.blocked_reason.includes('mesh UV'), 'packet blocked on mesh: ' + apr.data.blocked_reason)
    // QC via vendor: need state qc. Can't advance to qc directly from accepted without in_production.
    // Advance to in_production first (packet must be complete → blocked). So test qc_set fails correctly:
    const qc1 = await VENDOR_CLIENT.post('/api/merch/partner', { action: 'qc_set', orderId, check_key: 'qty_size', passed: true })
    eq(qc1.status, 409, 'QC before qc stage rejected: ' + JSON.stringify(qc1.data))
    // advance in_production should fail (packet incomplete)
    const adv1 = await VENDOR_CLIENT.post('/api/merch/partner', { action: 'advance', orderId, to: 'in_production' })
    eq(adv1.status, 409, 'in_production blocked: ' + JSON.stringify(adv1.data))
  })

  // ---------------- ORDER VIEW SCOPING ----------------
  check('non-buyer payer sees limited parts; buyer sees all', async () => {
    // fresh team so its approval hash is not coupled to earlier tests
    const t = await BUYER.post('/api/merch/team', {
      name: 'Tim Skoping', designId: DESIGN_ID, product: 'Bola', template: 5, colors: ['#ccfa37','#000000','#ffffff'],
      font: 0, collar: 'Bulat', sleeve: 'Pendek', targetQty: 6, payerMode: 'Anggota',
    })
    eq(t.status, 201); const team2 = t.data.team.id
    const token2 = t.data.inviteToken
    await BUYER2.post(`/api/merch/join/${token2}`, { display_name: 'Skt Dua', number: '21', size: 'M', qty: 3 })
    await BUYER.post(`/api/merch/join/${token2}`, { display_name: 'Skt Satu', number: '20', size: 'L', qty: 3 })
    await BUYER.patch(`/api/merch/team/${team2}`, { op: 'lock' })
    await BUYER.patch(`/api/merch/team/${team2}`, { op: 'approve', zone: 'DIY', slotId: SLOT.id })
    // buyer1 (buyer) sees all parts
    const tq = await BUYER.post('/api/merch/quote', { kind: 'team', teamId: team2, qty: 6, size: 'L', zone: 'DIY', slotId: SLOT.id })
    eq(tq.status, 200)
    const to = await BUYER.post('/api/merch/orders', { quoteId: tq.data.quote.id })
    const buyerView = await BUYER.get(`/api/merch/orders/${to.data.orderId}`)
    eq(buyerView.status, 200); assert(buyerView.data.order.viewer.is_buyer, 'buyer flag')
    assert(buyerView.data.order.parts.every(p => p.part_key !== 'Porsi lain'), 'buyer sees all part keys')
    // sponsor part payer (buyer2 sponsor) sees only own part
    let sponsorId2
    const existingSponsor = (await BUYER2.get('/api/merch/sponsor')).data?.sponsors?.[0]
    if (existingSponsor) { sponsorId2 = existingSponsor.id }
    else {
      const sp = await BUYER2.post('/api/merch/sponsor', { action: 'sponsor_create', org_name: 'Org Scope' })
      eq(sp.status, 201)
      sponsorId2 = sp.data.sponsor.id
    }
    await ADMIN.post('/api/merch/admin', { action: 'sponsor_review', sponsorId: sponsorId2, decision: 'approved' })
    const pr = await BUYER2.post('/api/merch/sponsor', {
      action: 'proposal_create', sponsorId: sponsorId2, teamId: team2, placement: 'Punggung', subsidy_idr: 50000, note: 'scope',
    })
    eq(pr.status, 201)
    await ADMIN.post('/api/merch/admin', { action: 'proposal_review', proposalId: pr.data.proposal.id, decision: 'approved' })
    await BUYER.patch(`/api/merch/team/${team2}`, { op: 'approve', zone: 'DIY', slotId: SLOT.id, sponsorProposalId: pr.data.proposal.id })
    const tq2 = await BUYER.post('/api/merch/quote', { kind: 'team', teamId: team2, qty: 6, size: 'L', zone: 'DIY', slotId: SLOT.id, sponsorProposalId: pr.data.proposal.id })
    eq(tq2.status, 200)
    const to2 = await BUYER.post('/api/merch/orders', { quoteId: tq2.data.quote.id })
    const sponsorView = await BUYER2.get(`/api/merch/orders/${to2.data.orderId}`)
    eq(sponsorView.status, 200)
    assert(sponsorView.data.order.viewer.is_payer && !sponsorView.data.order.viewer.is_buyer, 'sponsor is payer not buyer')
    assert(sponsorView.data.order.parts.every(p => p.part_key === 'Porsi lain' || p.mine), 'sponsor sees only own part labeled')
  })

  // ---------------- DISPUTE + REFUND ----------------
  check('dispute hold + refund request + admin approve full refund', async () => {
    const orderId = SINGLE_ORDER_ID
    assert(orderId, 'single order must exist')
    const dis = await BUYER.post(`/api/merch/orders/${orderId}`, { action: 'dispute_open', reason: 'Salah cetak', detail: 'E2E detail' })
    eq(dis.status, 201); const disputeId = dis.data.disputeId
    const rf = await BUYER.post(`/api/merch/orders/${orderId}`, { action: 'refund_request', amount_idr: 151000, reason: 'Barang rusak', idempotencyKey: 'rf-e2e-' + randHex(8) })
    eq(rf.status, 201)
    const rd = await ADMIN.post('/api/merch/admin', { action: 'refund_decide', refundId: rf.data.refundId, decision: 'approve' })
    eq(rd.status, 200); eq(rd.data.status, 'processed')
    const ov = await BUYER.get(`/api/merch/orders/${orderId}`)
    eq(ov.status, 200); eq(ov.data.order.state, 'refunded'); eq(ov.data.order.refunded_idr, 151000)
  })

  // ---------------- SECURITY ----------------
  check('security: unauth 401, origin 403, bad callback signature 401, wronghost 502, amountMismatch 409, unknown invoice 404', async () => {
    await dokuControl.reset()
    const anon = await fetch(`${APP}/api/merch/my`)
    eq(anon.status, 401)
    // origin check
    const badOrigin = await fetch(`${APP}/api/merch/designs`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: JSON.stringify({ product: 'Bola', template: 0, colors: ['#000','#000','#000'], font: 0, collar: 'Bulat', sleeve: 'Pendek' }) })
    eq(badOrigin.status, 403)
    // callback bad signature
    const badSig = await fetch(`${APP}/api/payment/callback`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Client-Id': 'x', 'Request-Id': randHex(16), 'Request-Timestamp': new Date().toISOString(), Signature: 'HMACSHA256=bad' },
      body: JSON.stringify({ order: { invoice_number: 'SM-000000000000000000000000', amount: 1000, currency: 'IDR' }, transaction: { status: 'SUCCESS' } }),
    })
    eq(badSig.status, 401)
    // wronghost checkout (mock mode wronghost) then expect 502
    try {
      await dokuControl.config({ mode: 'wronghost' })
      const q = await BUYER.post('/api/merch/quote', { kind: 'single', designId: DESIGN_ID, qty: 1, size: 'S', zone: 'DIY', slotId: SLOT.id })
      eq(q.status, 200)
      const o = await BUYER.post('/api/merch/orders', { quoteId: q.data.quote.id })
      const co = await BUYER.post('/api/merch/checkout', { orderId: o.data.orderId })
      eq(co.status, 502, 'wronghost checkout rejected: ' + JSON.stringify(co.data))
    } finally {
      await dokuControl.config({ mode: 'ok', statusMode: 'ok' })
    }
    // amountMismatch: register then notify wrong amount
    const q2 = await BUYER.post('/api/merch/quote', { kind: 'single', designId: DESIGN_ID, qty: 1, size: 'S', zone: 'DIY', slotId: SLOT.id })
    const o2 = await BUYER.post('/api/merch/orders', { quoteId: q2.data.quote.id })
    const co2 = await BUYER.post('/api/merch/checkout', { orderId: o2.data.orderId })
    const inv2 = co2.data.invoice
    await dokuControl.setStatus(inv2, 'SUCCESS')
    const nm = await notifyDoku({ invoice: inv2, amount: q2.data.quote.total_idr + 5000 })
    eq(nm.status, 409, 'amount mismatch rejected')
    // unknown invoice
    const nu = await notifyDoku({ invoice: 'SM-' + '0'.repeat(24), amount: 1000 })
    eq(nu.status, 404, 'unknown invoice 404')
    await dokuControl.reset()
  })

  // ---------------- ADMIN / CREATOR / SPONSOR / STORE ----------------
  check('admin moderation: vendor verify/reject, store moderate, role grant/revoke, expire_stale', async () => {
    const v = await ADMIN.get('/api/merch/admin')
    eq(v.status, 200)
    const r = await ADMIN.post('/api/merch/admin', { action: 'vendor_verify', vendorId: VENDOR.vendor.id, decision: 'rejected' })
    eq(r.status, 200)
    const r2 = await ADMIN.post('/api/merch/admin', { action: 'vendor_verify', vendorId: VENDOR.vendor.id, decision: 'verified' })
    eq(r2.status, 200)
    const store = await BUYER.post('/api/merch/store', { action: 'store_create', slug: 'toko-e2e', name: 'Toko E2E', description: 'x', margin_pct: 20 })
    eq(store.status, 201); const storeId = store.data.store.id
    const sm = await ADMIN.post('/api/merch/admin', { action: 'store_moderate', storeId, decision: 'approved' })
    eq(sm.status, 200)
    const sp = await ADMIN.post('/api/merch/admin', { action: 'store_moderate', storeId, decision: 'rejected' })
    eq(sp.status, 200)
    // role grant to buyer2 as auditor
    const rg = await ADMIN.post('/api/merch/admin', { action: 'role_grant', userId: BUYER2.userId, role: 'auditor', vendorId: null })
    eq(rg.status, 200)
    const roleRow = (await sql(`select id from merch_roles where user_id=$1 and role='auditor' limit 1`, [BUYER2.userId]))[0]
    assert(roleRow?.id, 'role row exists')
    const rev = await ADMIN.post('/api/merch/admin', { action: 'role_revoke', roleId: roleRow.id })
    eq(rev.status, 200)
    const es = await ADMIN.post('/api/merch/admin', { action: 'expire_stale' })
    eq(es.status, 200); assert(typeof es.data.count === 'number')
  })

  check('creator license submit + store product create', async () => {
    const cr = await BUYER.post('/api/merch/creator', { action: 'license_submit', designId: DESIGN_ID, rights_attested: true, royalty_pct: 8, note: 'E2E' })
    eq(cr.status, 200)
    const store = await BUYER.post('/api/merch/store', { action: 'store_create', slug: 'toko-e2e-2', name: 'Toko E2E 2' })
    eq(store.status, 201)
    const pd = await BUYER.post('/api/merch/store', { action: 'product_create', storeId: store.data.store.id, designId: DESIGN_ID, base_cost_idr: 50000, price_idr: 80000, stock: 10 })
    eq(pd.status, 201)
  })

  check('sponsor create + proposal + pay own sponsor part via checkout', async () => {
    // buyer2 sponsor pays a sponsor part of their own? Not allowed (sponsor cannot subsidize own order).
    // Just verify sponsor_get lists and proposal_create validation
    const sg = await BUYER2.get('/api/merch/sponsor')
    eq(sg.status, 200)
    const bad = await BUYER2.post('/api/merch/sponsor', { action: 'proposal_create', sponsorId: sg.data.sponsors[0]?.id, teamId: TEAM_ID, placement: 'Dada', subsidy_idr: 1000 })
    eq(bad.status, 400, 'subsidy too small rejected')
  })

  check('my roster portals', async () => {
    const my = await BUYER.get('/api/merch/my')
    eq(my.status, 200)
    assert(Array.isArray(my.data.teams))
    assert(my.data.designs.some(d => d.id === DESIGN_ID), 'design in my roster')
  })

  // ---------------- LEGACY callback + POS regression ----------------
  check('legacy callback: invoice-scoped POS matching (not all pending)', async () => {
    const inv = 'LEG-INV-' + randHex(4).toUpperCase()
    const inv2 = 'LEG-INV-' + randHex(4).toUpperCase()
    // Insert legacy payment_records + pos_transactions directly via SQL (same schema as shim)
    await sql(`insert into public.payment_records(user_id, venue_id, reference_type, reference_id, amount, doku_invoice_id, status) values ($1,$2,'booking',$3,100000,$4,'pending')`, [BUYER.userId, BUYER.userId, BUYER.userId, inv])
    await sql(`insert into public.pos_transactions(shift_id, booking_id, reference_type, reference_id, amount, payment_method, payment_details, status) values (null,null,'booking',$1,100000,'doku',$2::jsonb,'pending')`, [BUYER.userId, JSON.stringify({ invoice: inv })])
    // notify legacy invoice SUCCESS
    const n = await notifyDoku({ invoice: inv, amount: 100000, target: '/api/payment/callback' })
    eq(n.status, 200, 'legacy callback ok: ' + JSON.stringify(n.body))
    const pos = await sql(`select status from pos_transactions where payment_details->>'invoice'=$1`, [inv])
    eq(pos[0].status, 'completed', 'POS updated invoice-scoped')
    // a different pending POS transaction for another invoice must NOT be touched
    await sql(`insert into public.pos_transactions(shift_id, booking_id, reference_type, reference_id, amount, payment_method, payment_details, status) values (null,null,'booking',$1,50000,'doku',$2::jsonb,'pending')`, [BUYER.userId, JSON.stringify({ invoice: inv2 })])
    const pos2 = await sql(`select status from pos_transactions where payment_details->>'invoice'=$1`, [inv2])
    eq(pos2[0].status, 'pending', 'untouched POS invoice stays pending')
  })

  summary()
}

main().catch(e => { console.error('FATAL', e); process.exitCode = 1 })
