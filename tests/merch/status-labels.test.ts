import test from "node:test"
import assert from "node:assert/strict"
import {
  assetKindLabel,
  commissionKindLabel,
  creatorLicenseSummary,
  creatorRoyaltyExample,
  firstAvailableNumber,
  orderKindLabel,
  orderNextStep,
  payerModeLabel,
  sponsorFlowSteps,
  sponsorProposalSummary,
  stateLabel,
  storeModerationSummary,
  storePreviewSeed,
  storeProductBuyState,
  storePublicUrl,
  teamNextStep,
} from "../../src/lib/merch/status-labels.ts"

test("label bahasa Indonesia untuk status, jenis pesanan, aset, komisi, dan pembayar", () => {
  assert.equal(stateLabel("pending"), "Menunggu tinjauan")
  assert.equal(stateLabel("approved"), "Disetujui")
  assert.equal(stateLabel("rejected"), "Ditolak")
  assert.equal(stateLabel("paid"), "Lunas")
  assert.equal(stateLabel("shipped"), "Dikirim")
  assert.equal(stateLabel(""), "-")

  assert.equal(orderKindLabel("single"), "Satuan")
  assert.equal(orderKindLabel("team"), "Tim")
  assert.equal(orderKindLabel("store"), "Toko resmi")
  assert.equal(orderKindLabel("unknown"), "Pesanan")

  assert.equal(assetKindLabel("logo"), "Logo")
  assert.equal(assetKindLabel("proof_image"), "Contoh desain")

  assert.equal(commissionKindLabel("creator_royalty"), "Royalti kreator")
  assert.equal(payerModeLabel("Ketua"), "Ditanggung ketua tim")
  assert.equal(payerModeLabel("Anggota"), "Patungan per anggota")
  assert.equal(payerModeLabel("Sponsor"), "Didukung sponsor")
})

test("storeModerationSummary menghasilkan langkah berurutan untuk menunggu, tayang, siap tayang, dan ditolak", () => {
  const pending = storeModerationSummary({ moderation: "pending", published: false, hasProducts: true })
  assert.equal(pending.headline, "Menunggu tinjauan")
  assert.equal(pending.steps.length, 3)
  assert.equal(pending.steps[0].state, "done")
  assert.equal(pending.steps[1].state, "active")
  assert.equal(pending.steps[2].state, "pending")

  const ready = storeModerationSummary({ moderation: "approved", published: false, hasProducts: true })
  assert.equal(ready.headline, "Disetujui — siap tayang")
  assert.equal(ready.steps[1].state, "done")
  assert.equal(ready.steps[2].state, "active")
  assert.equal(ready.isLive, false)

  const live = storeModerationSummary({ moderation: "approved", published: true, hasProducts: true })
  assert.equal(live.headline, "Tayang")
  assert.equal(live.isLive, true)
  assert.deepEqual(live.steps.map(s => s.state), ["done", "done", "done"])

  const rejected = storeModerationSummary({
    moderation: "rejected",
    published: false,
    hasProducts: true,
    rejectionReason: "Logo belum jelas",
  })
  assert.equal(rejected.headline, "Ditolak")
  assert.equal(rejected.isRejected, true)
  assert.equal(rejected.steps[1].state, "error")
  assert.match(rejected.description, /Logo belum jelas/)
})

test("storePublicUrl dan storePreviewSeed stabil dan bersih", () => {
  assert.equal(storePublicUrl("garuda-fc", "https://stadione.id/"), "https://stadione.id/merch/store/garuda-fc")
  assert.equal(storePublicUrl("/garuda-fc/"), "/merch/store/garuda-fc")
  const seedA = storePreviewSeed("garuda-fc")
  const seedB = storePreviewSeed("garuda-fc")
  assert.deepEqual(seedA, seedB)
  assert.ok(seedA.template >= 0 && seedA.template < 30)
  assert.ok(seedA.paletteIndex >= 0 && seedA.paletteIndex < 10)
})

test("storeProductBuyState menangani preorder, stok rendah, habis, dan jumlah melebihi stok", () => {
  const preorder = storeProductBuyState({ preorder: true, stock: 0, qty: 2, etaDays: 14 })
  assert.equal(preorder.isPreorder, true)
  assert.equal(preorder.disabled, false)
  assert.equal(preorder.badgeLabel, "Preorder")
  assert.equal(preorder.etaLabel, "Perkiraan kirim 14 hari kerja")
  assert.equal(preorder.buttonLabel, "Preorder 2 pcs")

  const habis = storeProductBuyState({ preorder: false, stock: 0, qty: 1 })
  assert.equal(habis.isOutOfStock, true)
  assert.equal(habis.disabled, true)
  assert.equal(habis.badgeLabel, "Habis")
  assert.equal(habis.buttonLabel, "Habis")

  const low = storeProductBuyState({ preorder: false, stock: 3, qty: 2, lowStockThreshold: 6 })
  assert.equal(low.isLowStock, true)
  assert.equal(low.disabled, false)
  assert.equal(low.badgeLabel, "Sisa 3")
  assert.equal(low.buttonLabel, "Beli 2 pcs")

  const short = storeProductBuyState({ preorder: false, stock: 3, qty: 5, lowStockThreshold: 6 })
  assert.equal(short.disabled, true)
  assert.equal(short.buttonLabel, "Sisa 3 pcs")

  const plenty = storeProductBuyState({ preorder: false, stock: 25, qty: 1, lowStockThreshold: 6 })
  assert.equal(plenty.isLowStock, false)
  assert.equal(plenty.badgeLabel, "Stok 25")
  assert.equal(plenty.buttonLabel, "Beli sekarang")
})

test("creatorRoyaltyExample menghitung contoh royalti dari Rp100.000", () => {
  const ex5 = creatorRoyaltyExample(5)
  assert.equal(ex5.amountIdr, 5000)
  assert.equal(ex5.text, "Dari tiap penjualan Rp100.000, kamu terima Rp 5.000")

  const ex12 = creatorRoyaltyExample(12)
  assert.equal(ex12.amountIdr, 12000)
  assert.equal(ex12.text, "Dari tiap penjualan Rp100.000, kamu terima Rp 12.000")

  const clamped = creatorRoyaltyExample(50)
  assert.equal(clamped.pct, 25)
  assert.equal(clamped.amountIdr, 25000)
})

test("creatorLicenseSummary memetakan langkah berurutan untuk belum diajukan, pending, approved, dan rejected", () => {
  const fresh = creatorLicenseSummary(null)
  assert.equal(fresh.headline, "Siap diajukan")
  assert.equal(fresh.steps[0].state, "active")

  const pending = creatorLicenseSummary("pending")
  assert.equal(pending.headline, "Menunggu tinjauan")
  assert.deepEqual(pending.steps.map(s => s.state), ["done", "active", "pending"])

  const approved = creatorLicenseSummary("approved")
  assert.equal(approved.headline, "Disetujui")
  assert.deepEqual(approved.steps.map(s => s.state), ["done", "done", "done"])

  const rejected = creatorLicenseSummary("rejected", "Resolusi kurang tajam")
  assert.equal(rejected.headline, "Ditolak")
  assert.equal(rejected.steps[2].state, "error")
  assert.match(rejected.description, /Resolusi kurang tajam/)
})

test("sponsorFlowSteps dan sponsorProposalSummary menunjukkan alur 3 langkah dan tombol tautkan ke tim", () => {
  const flowInit = sponsorFlowSteps({
    hasProfile: true,
    profileStatus: "approved",
    hasProposal: false,
    hasApprovedProposal: false,
    hasLinkedOrder: false,
  })
  assert.equal(flowInit.length, 3)
  assert.deepEqual(flowInit.map(s => s.state), ["active", "pending", "pending"])

  const flowApproved = sponsorFlowSteps({
    hasProfile: true,
    profileStatus: "approved",
    hasProposal: true,
    hasApprovedProposal: true,
    hasLinkedOrder: false,
  })
  assert.deepEqual(flowApproved.map(s => s.state), ["done", "done", "active"])

  const propApproved = sponsorProposalSummary({
    status: "approved",
    hasTeam: true,
    hasAvailableTeams: true,
    hasOrder: false,
    teamName: "Garuda FC",
  })
  assert.equal(propApproved.canLinkTeam, true)
  assert.equal(propApproved.steps[2].state, "active")

  const propNoTeams = sponsorProposalSummary({
    status: "approved",
    hasTeam: false,
    hasAvailableTeams: false,
    hasOrder: false,
  })
  assert.equal(propNoTeams.canLinkTeam, false)

  const propSubmitted = sponsorProposalSummary({
    status: "submitted",
    hasTeam: true,
    hasAvailableTeams: true,
    hasOrder: false,
  })
  assert.equal(propSubmitted.canLinkTeam, false)
  assert.equal(propSubmitted.steps[1].state, "active")
})

test("firstAvailableNumber memilih nomor punggung 1-99 yang belum dipakai", () => {
  assert.equal(firstAvailableNumber([], 10), 10)
  assert.equal(firstAvailableNumber(["10"], 10), 1)
  assert.equal(firstAvailableNumber([1, 2, 10], 10), 3)
  assert.equal(firstAvailableNumber([1, 2, 3], 7), 7)
})

test("orderNextStep dan teamNextStep memberi langkah berikutnya yang jelas dari state yang ada", () => {
  assert.equal(orderNextStep({ id: "o1", state: "pending" }).label, "Bayar bagianmu")
  assert.equal(orderNextStep({ id: "o1", state: "pending" }).href, "/merch/checkout?orderId=o1")
  assert.equal(orderNextStep({ id: "o2", state: "shipped" }).label, "Lacak kiriman")
  assert.equal(orderNextStep({ id: "o3", state: "paid" }).label, "Cek contoh desain & produksi")
  assert.equal(orderNextStep({ id: "o4", state: "expired" }).label, "Buat pesanan baru")

  assert.equal(
    teamNextStep({ id: "t1", locked: false, member_count: 0, total_qty: 0, target_qty: 12 }).label,
    "Ajak anggota masuk tim",
  )
  assert.equal(
    teamNextStep({ id: "t1", locked: false, member_count: 4, total_qty: 4, target_qty: 12 }).label,
    "Kunci daftar pemain",
  )
  assert.equal(
    teamNextStep({ id: "t1", locked: true, approved_at: null, member_count: 12, total_qty: 12, target_qty: 12 }).label,
    "Menunggu persetujuan harga",
  )
  assert.equal(
    teamNextStep({ id: "t1", locked: true, approved_at: "2026-12-01T00:00:00Z", member_count: 12, total_qty: 12, target_qty: 12 }).label,
    "Lanjut buat pesanan & bayar",
  )
  assert.equal(
    teamNextStep(
      { id: "t1", locked: true, approved_at: "2026-12-01T00:00:00Z", member_count: 12, total_qty: 12, target_qty: 12 },
      { id: "ord-9", state: "pending" },
    ).label,
    "Bayar bagianmu",
  )
  assert.equal(
    teamNextStep(
      { id: "t1", locked: true, approved_at: "2026-12-01T00:00:00Z", member_count: 12, total_qty: 12, target_qty: 12 },
      { id: "ord-9", state: "shipped" },
    ).label,
    "Lacak kiriman",
  )
})
