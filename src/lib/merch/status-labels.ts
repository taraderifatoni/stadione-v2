/** Pure status labels, step timelines, and next-step helpers for Stadione Merch. */

export type Tone = "" | "lime" | "ok" | "warn" | "danger"
export type StepState = "done" | "active" | "pending" | "error"

export interface StatusStep {
  key: string
  label: string
  desc?: string
  state: StepState
}

export interface NextStepInfo {
  label: string
  hint: string
  actionLabel: string
  href: string
  tone: Tone
}

const STATE_LABELS: Record<string, string> = {
  paid: "Lunas",
  processed: "Selesai",
  approved: "Disetujui",
  delivered: "Diterima",
  accepted: "Diterima",
  verified: "Terverifikasi",
  published: "Tayang",
  pending: "Menunggu tinjauan",
  creating: "Disiapkan",
  quoted: "Menunggu pembayaran",
  submitted: "Menunggu tinjauan",
  requested: "Diajukan",
  qc: "Cek kualitas",
  in_production: "Diproduksi",
  shipped: "Dikirim",
  open: "Aktif",
  saved: "Tersimpan",
  draft: "Draf",
  expired: "Kedaluwarsa",
  rejected: "Ditolak",
  failed: "Gagal",
  cancelled: "Dibatalkan",
  refunded: "Dana dikembalikan",
  suspended: "Ditangguhkan",
  qc_failed: "Perlu perbaikan",
}

const ORDER_KIND_LABELS: Record<string, string> = {
  single: "Satuan",
  team: "Tim",
  store: "Toko resmi",
  reorder: "Pesan ulang",
}

const ASSET_KIND_LABELS: Record<string, string> = {
  logo: "Logo",
  proof_image: "Contoh desain",
}

const COMMISSION_KIND_LABELS: Record<string, string> = {
  creator_royalty: "Royalti kreator",
  store_margin: "Keuntungan toko",
}

const PAYER_MODE_LABELS: Record<string, string> = {
  Ketua: "Ditanggung ketua tim",
  Anggota: "Patungan per anggota",
  Sponsor: "Didukung sponsor",
}

function formatRupiahCompact(amount: number): string {
  return "Rp" + Math.round(amount).toLocaleString("id-ID")
}

function formatRupiahSpaced(amount: number): string {
  return "Rp " + Math.round(amount).toLocaleString("id-ID")
}

export function stateLabel(state: unknown): string {
  const key = String(state ?? "").trim()
  if (!key) return "-"
  return STATE_LABELS[key] ?? key
}

export function orderKindLabel(kind: unknown): string {
  const key = String(kind ?? "").trim()
  return ORDER_KIND_LABELS[key] ?? "Pesanan"
}

export function assetKindLabel(kind: unknown): string {
  const key = String(kind ?? "").trim()
  return ASSET_KIND_LABELS[key] ?? "Berkas"
}

export function commissionKindLabel(kind: unknown): string {
  const key = String(kind ?? "").trim()
  return COMMISSION_KIND_LABELS[key] ?? "Komisi"
}

export function payerModeLabel(mode: unknown): string {
  const key = String(mode ?? "").trim()
  return PAYER_MODE_LABELS[key] ?? "Sesuai kesepakatan tim"
}

// ---------------------------------------------------------------------------
// 1. Official Store moderation & sharing
// ---------------------------------------------------------------------------
export interface StoreModerationInput {
  moderation?: string | null
  published?: boolean
  hasProducts?: boolean
  rejectionReason?: string | null
}

export interface StoreModerationSummary {
  steps: StatusStep[]
  headline: string
  description: string
  tone: Tone
  isLive: boolean
  isRejected: boolean
}

export function storeModerationSummary(input: StoreModerationInput): StoreModerationSummary {
  const mod = String(input.moderation || "pending")
  const published = Boolean(input.published)
  const hasProducts = Boolean(input.hasProducts)
  const reason = String(input.rejectionReason || "").trim()

  if (mod === "rejected") {
    return {
      steps: [
        { key: "created", label: "Toko dibuat", state: "done" },
        {
          key: "review",
          label: "Ditolak",
          desc: reason || "Perlu perbaikan sebelum tayang",
          state: "error",
        },
        { key: "live", label: "Tayang", state: "pending" },
      ],
      headline: "Ditolak",
      description: reason
        ? `Alasan penolakan: ${reason}. Perbaiki detail atau produk tokomu lalu ajukan tinjauan ulang.`
        : "Pengajuan toko belum disetujui. Periksa detail toko dan produkmu, lalu ajukan tinjauan ulang.",
      tone: "danger",
      isLive: false,
      isRejected: true,
    }
  }

  if (mod === "approved" && published) {
    return {
      steps: [
        { key: "created", label: "Toko dibuat", state: "done" },
        { key: "review", label: "Disetujui", state: "done" },
        { key: "live", label: "Tayang", desc: "Aktif di direktori publik", state: "done" },
      ],
      headline: "Tayang",
      description: "Tokomu sudah tampil untuk umum dan siap menerima pesanan. Bagikan tautan toko ke komunitasmu sekarang.",
      tone: "ok",
      isLive: true,
      isRejected: false,
    }
  }

  if (mod === "approved" && !published) {
    return {
      steps: [
        { key: "created", label: "Toko dibuat", state: "done" },
        { key: "review", label: "Disetujui", state: "done" },
        { key: "live", label: "Siap tayang", desc: "Tekan Tayangkan untuk mulai jualan", state: "active" },
      ],
      headline: "Disetujui — siap tayang",
      description: "Tokomu sudah lolos tinjauan. Tekan tombol Tayangkan agar tampil di daftar toko publik.",
      tone: "lime",
      isLive: false,
      isRejected: false,
    }
  }

  return {
    steps: [
      { key: "created", label: "Toko dibuat", state: "done" },
      {
        key: "review",
        label: "Menunggu tinjauan",
        desc: hasProducts ? "Sedang ditinjau tim Stadione" : "Tambahkan produk lalu ajukan tinjauan",
        state: "active",
      },
      { key: "live", label: "Tayang", state: "pending" },
    ],
    headline: "Menunggu tinjauan",
    description: hasProducts
      ? "Tokomu sedang menunggu tinjauan tim Stadione. Sambil menunggu, kamu bisa menambah produk atau menyiapkan tautan promosi."
      : "Tambahkan minimal satu produk dari desain tersimpan, lalu tekan Ajukan tinjauan agar tokomu segera ditayangkan.",
    tone: "warn",
    isLive: false,
    isRejected: false,
  }
}

export function storePublicUrl(slug: string, origin = ""): string {
  const cleanSlug = String(slug || "").trim().replace(/^\/+|\/+$/g, "")
  const base = String(origin || "").replace(/\/+$/, "")
  return `${base}/merch/store/${cleanSlug}`
}

export function storePreviewSeed(slug: string): { template: number; paletteIndex: number; product: string } {
  const products = ["Bola", "Futsal", "Lari", "Basket", "Kaos", "Hoodie"]
  let hash = 0
  const text = String(slug || "toko")
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0
  }
  return {
    template: hash % 30,
    paletteIndex: hash % 10,
    product: products[hash % products.length],
  }
}

// ---------------------------------------------------------------------------
// 2. Store Product availability & buy CTA
// ---------------------------------------------------------------------------
export interface StoreProductBuyInput {
  stock?: number | null
  preorder?: boolean
  qty: number
  etaDays?: number | null
  etaText?: string | null
  lowStockThreshold?: number
}

export interface StoreProductBuyState {
  isPreorder: boolean
  isOutOfStock: boolean
  isLowStock: boolean
  disabled: boolean
  badgeLabel: string
  badgeTone: Tone
  etaLabel: string
  buttonLabel: string
}

export function storeProductBuyState(input: StoreProductBuyInput): StoreProductBuyState {
  const qty = Math.max(1, Math.floor(Number(input.qty) || 1))
  const stock = Math.max(0, Math.floor(Number(input.stock) || 0))
  const threshold = Math.max(1, Math.floor(Number(input.lowStockThreshold ?? 6) || 6))
  const isPreorder = Boolean(input.preorder)

  if (isPreorder) {
    let etaLabel = ""
    const rawEta = String(input.etaText || "").trim()
    if (rawEta) {
      etaLabel = `Perkiraan kirim: ${rawEta}`
    } else if (Number.isFinite(Number(input.etaDays)) && Number(input.etaDays) > 0) {
      etaLabel = `Perkiraan kirim ${Math.round(Number(input.etaDays))} hari kerja`
    }
    return {
      isPreorder: true,
      isOutOfStock: false,
      isLowStock: false,
      disabled: false,
      badgeLabel: "Preorder",
      badgeTone: "lime",
      etaLabel,
      buttonLabel: qty > 1 ? `Preorder ${qty} pcs` : "Preorder sekarang",
    }
  }

  if (stock <= 0) {
    return {
      isPreorder: false,
      isOutOfStock: true,
      isLowStock: false,
      disabled: true,
      badgeLabel: "Habis",
      badgeTone: "danger",
      etaLabel: "",
      buttonLabel: "Habis",
    }
  }

  const isLowStock = stock <= threshold
  if (stock < qty) {
    return {
      isPreorder: false,
      isOutOfStock: false,
      isLowStock,
      disabled: true,
      badgeLabel: `Sisa ${stock}`,
      badgeTone: "warn",
      etaLabel: "",
      buttonLabel: `Sisa ${stock} pcs`,
    }
  }

  return {
    isPreorder: false,
    isOutOfStock: false,
    isLowStock,
    disabled: false,
    badgeLabel: isLowStock ? `Sisa ${stock}` : `Stok ${stock}`,
    badgeTone: isLowStock ? "warn" : "ok",
    etaLabel: "",
    buttonLabel: qty > 1 ? `Beli ${qty} pcs` : "Beli sekarang",
  }
}

// ---------------------------------------------------------------------------
// 3. Creator royalty example & license steps
// ---------------------------------------------------------------------------
export interface CreatorRoyaltyExample {
  pct: number
  samplePriceIdr: number
  amountIdr: number
  text: string
}

export function creatorRoyaltyExample(royaltyPct: number, samplePriceIdr = 100_000): CreatorRoyaltyExample {
  const pct = Number.isFinite(royaltyPct) ? Math.min(25, Math.max(0, Math.round(royaltyPct))) : 0
  const base = Number.isFinite(samplePriceIdr) && samplePriceIdr > 0 ? Math.round(samplePriceIdr) : 100_000
  const amountIdr = Math.round((base * pct) / 100)
  return {
    pct,
    samplePriceIdr: base,
    amountIdr,
    text: `Dari tiap penjualan ${formatRupiahCompact(base)}, kamu terima ${formatRupiahSpaced(amountIdr)}`,
  }
}

export interface CreatorLicenseSummary {
  steps: StatusStep[]
  headline: string
  description: string
  tone: Tone
}

export function creatorLicenseSummary(status?: string | null, note?: string | null): CreatorLicenseSummary {
  const s = String(status || "").trim()
  const cleanNote = String(note || "").trim()

  if (s === "approved") {
    return {
      steps: [
        { key: "submitted", label: "Diajukan", state: "done" },
        { key: "review", label: "Ditinjau", state: "done" },
        { key: "result", label: "Disetujui", desc: "Aktif menghasilkan royalti", state: "done" },
      ],
      headline: "Disetujui",
      description: "Lisensi desainmu aktif. Royalti otomatis tercatat setiap kali ada pesanan lunas dari desain ini.",
      tone: "ok",
    }
  }

  if (s === "rejected") {
    return {
      steps: [
        { key: "submitted", label: "Diajukan", state: "done" },
        { key: "review", label: "Ditinjau", state: "done" },
        { key: "result", label: "Ditolak", desc: cleanNote || "Perlu revisi desain", state: "error" },
      ],
      headline: "Ditolak",
      description: cleanNote
        ? `Alasan: ${cleanNote}. Perbaiki desainmu di Studio lalu ajukan ulang lisensi.`
        : "Pengajuan belum disetujui. Perbaiki detail desainmu di Studio lalu ajukan ulang lisensi.",
      tone: "danger",
    }
  }

  if (s === "pending" || s === "submitted") {
    return {
      steps: [
        { key: "submitted", label: "Diajukan", state: "done" },
        { key: "review", label: "Menunggu tinjauan", desc: "Sedang diperiksa tim Stadione", state: "active" },
        { key: "result", label: "Disetujui", state: "pending" },
      ],
      headline: "Menunggu tinjauan",
      description: "Pengajuan lisensimu sedang ditinjau tim Stadione. Kamu bisa sambil menyiapkan desain baru di Studio.",
      tone: "warn",
    }
  }

  return {
    steps: [
      { key: "submitted", label: "Belum diajukan", desc: "Atur royalti lalu ajukan", state: "active" },
      { key: "review", label: "Ditinjau", state: "pending" },
      { key: "result", label: "Disetujui", state: "pending" },
    ],
    headline: "Siap diajukan",
    description: "Atur persentase royalti di atas, centang pernyataan karya asli, lalu ajukan lisensi desain ini.",
    tone: "",
  }
}

// ---------------------------------------------------------------------------
// 4. Sponsor 3-step flow & proposal status
// ---------------------------------------------------------------------------
export interface SponsorFlowInput {
  hasProfile: boolean
  profileStatus?: string | null
  hasProposal: boolean
  hasApprovedProposal: boolean
  hasLinkedOrder: boolean
}

export function sponsorFlowSteps(input: SponsorFlowInput): StatusStep[] {
  const step1Done = input.hasProposal
  const step2Done = input.hasApprovedProposal
  const step3Done = input.hasLinkedOrder

  return [
    {
      key: "submit",
      label: "1. Ajukan",
      desc: input.hasProfile
        ? "Pilih posisi logo, nilai subsidi, dan tim tujuan"
        : "Daftarkan brand lalu kirim proposal subsidi",
      state: step1Done ? "done" : "active",
    },
    {
      key: "approve",
      label: "2. Disetujui admin",
      desc: step2Done
        ? "Proposal disetujui dan siap dipakai tim"
        : "Tim Stadione meninjau profil & proposalmu",
      state: step2Done ? "done" : step1Done ? "active" : "pending",
    },
    {
      key: "link",
      label: "3. Tautkan ke tim",
      desc: step3Done
        ? "Subsidi terpasang di pesanan tim"
        : "Tautkan ke tim agar potongan otomatis masuk ke tagihan",
      state: step3Done ? "done" : step2Done ? "active" : "pending",
    },
  ]
}

export interface SponsorProposalSummary {
  steps: StatusStep[]
  headline: string
  description: string
  tone: Tone
  canLinkTeam: boolean
}

export function sponsorProposalSummary(input: {
  status?: string | null
  hasTeam: boolean
  hasAvailableTeams: boolean
  hasOrder: boolean
  teamName?: string | null
  note?: string | null
}): SponsorProposalSummary {
  const s = String(input.status || "submitted")
  const teamLabel = input.teamName ? `Tim ${input.teamName}` : "tim pilihanmu"

  if (s === "rejected") {
    const reason = String(input.note || "").trim()
    return {
      steps: [
        { key: "submit", label: "Diajukan", state: "done" },
        { key: "approve", label: "Ditolak", desc: reason || undefined, state: "error" },
        { key: "link", label: "Tautkan ke tim", state: "pending" },
      ],
      headline: "Ditolak",
      description: reason
        ? `Proposal tidak dilanjutkan (${reason}). Kamu bisa mengirim proposal baru dengan penyesuaian.`
        : "Proposal tidak dilanjutkan. Kamu bisa mengajukan proposal subsidi baru kapan saja.",
      tone: "danger",
      canLinkTeam: false,
    }
  }

  if (s === "approved" && input.hasOrder) {
    return {
      steps: [
        { key: "submit", label: "Diajukan", state: "done" },
        { key: "approve", label: "Disetujui admin", state: "done" },
        { key: "link", label: "Tertaut ke pesanan", state: "done" },
      ],
      headline: "Sudah tertaut ke pesanan",
      description: `Subsidimu sudah aktif di pesanan ${teamLabel}. Selesaikan pembayaran porsi sponsor di bagian bawah.`,
      tone: "ok",
      canLinkTeam: false,
    }
  }

  if (s === "approved") {
    const canLinkTeam = input.hasTeam || input.hasAvailableTeams
    return {
      steps: [
        { key: "submit", label: "Diajukan", state: "done" },
        { key: "approve", label: "Disetujui admin", state: "done" },
        { key: "link", label: "Tautkan ke tim", state: "active" },
      ],
      headline: "Disetujui — siap ditautkan",
      description: input.hasTeam
        ? `Proposal sudah disetujui. Buka halaman ${teamLabel} untuk menautkan subsidi ke penawaran tim.`
        : input.hasAvailableTeams
          ? "Proposal sudah disetujui. Pilih tim tujuan untuk menautkan subsidimu."
          : "Proposal sudah disetujui. Menunggu tim dibuat agar subsidimu bisa ditautkan.",
      tone: "lime",
      canLinkTeam,
    }
  }

  return {
    steps: [
      { key: "submit", label: "Diajukan", state: "done" },
      { key: "approve", label: "Menunggu persetujuan admin", state: "active" },
      { key: "link", label: "Tautkan ke tim", state: "pending" },
    ],
    headline: "Menunggu persetujuan",
    description: "Proposalmu sedang ditinjau tim Stadione. Setelah disetujui, kamu bisa langsung menautkannya ke tim.",
    tone: "warn",
    canLinkTeam: false,
  }
}

// ---------------------------------------------------------------------------
// 5. Join team helper: pick first unused jersey number 1-99
// ---------------------------------------------------------------------------
export function firstAvailableNumber(usedNumbers: Iterable<string | number | null | undefined>, preferred = 10): number {
  const used = new Set<number>()
  for (const raw of usedNumbers) {
    const n = Number(raw)
    if (Number.isInteger(n) && n >= 1 && n <= 99) used.add(n)
  }
  const pref = Math.min(99, Math.max(1, Math.round(preferred)))
  if (!used.has(pref)) return pref
  for (let n = 1; n <= 99; n++) {
    if (!used.has(n)) return n
  }
  return pref
}

// ---------------------------------------------------------------------------
// 6. My page: next step per order & per team
// ---------------------------------------------------------------------------
export function orderNextStep(order: { id: string; state?: string | null }): NextStepInfo {
  const s = String(order.state || "").trim()
  const detailHref = `/merch/orders/${order.id}`

  if (s === "pending" || s === "quoted" || s === "creating") {
    return {
      label: "Bayar bagianmu",
      hint: "Selesaikan pembayaran sebelum batas waktu habis.",
      actionLabel: "Bayar sekarang",
      href: `/merch/checkout?orderId=${order.id}`,
      tone: "warn",
    }
  }
  if (s === "shipped") {
    return {
      label: "Lacak kiriman",
      hint: "Pesanan sudah dikirim. Cek kurir dan nomor resi.",
      actionLabel: "Lacak kiriman",
      href: detailHref,
      tone: "lime",
    }
  }
  if (s === "in_production" || s === "qc") {
    return {
      label: "Pantau produksi",
      hint: "Pesanan sedang dikerjakan oleh pembuat.",
      actionLabel: "Lihat progres",
      href: detailHref,
      tone: "lime",
    }
  }
  if (s === "paid") {
    return {
      label: "Cek contoh desain & produksi",
      hint: "Pembayaran lunas. Pantau persetujuan contoh desain dan pengiriman.",
      actionLabel: "Pantau pesanan",
      href: detailHref,
      tone: "ok",
    }
  }
  if (s === "delivered") {
    return {
      label: "Pesanan diterima",
      hint: "Sudah sampai. Kamu bisa pesan ulang kapan saja.",
      actionLabel: "Lihat rincian",
      href: detailHref,
      tone: "ok",
    }
  }
  if (s === "refunded") {
    return {
      label: "Dana sudah dikembalikan",
      hint: "Pengembalian dana selesai diproses.",
      actionLabel: "Lihat rincian",
      href: detailHref,
      tone: "",
    }
  }
  if (s === "expired" || s === "cancelled" || s === "failed") {
    return {
      label: "Buat pesanan baru",
      hint: "Pesanan ini tidak berlanjut. Kamu bisa hitung ulang dan pesan lagi.",
      actionLabel: "Pesan ulang",
      href: detailHref,
      tone: "danger",
    }
  }
  return {
    label: "Lihat detail pesanan",
    hint: "Pantau perkembangan pesananmu di halaman detail.",
    actionLabel: "Buka pesanan",
    href: detailHref,
    tone: "",
  }
}

export function teamNextStep(
  team: {
    id: string
    locked?: boolean
    approved_at?: string | null
    member_count?: number
    total_qty?: number
    target_qty?: number
  },
  latestOrder?: { id: string; state?: string | null } | null,
): NextStepInfo {
  const teamHref = `/merch/team/${team.id}`

  if (latestOrder) {
    const os = String(latestOrder.state || "")
    if (os === "pending" || os === "quoted" || os === "creating") {
      return {
        label: "Bayar bagianmu",
        hint: "Pesanan tim menunggu pembayaran agar produksi bisa dimulai.",
        actionLabel: "Bayar sekarang",
        href: `/merch/checkout?orderId=${latestOrder.id}`,
        tone: "warn",
      }
    }
    if (os === "shipped") {
      return {
        label: "Lacak kiriman",
        hint: "Pesanan tim sedang dalam perjalanan.",
        actionLabel: "Lacak kiriman",
        href: `/merch/orders/${latestOrder.id}`,
        tone: "lime",
      }
    }
    if (os === "paid" || os === "in_production" || os === "qc") {
      return {
        label: "Pantau produksi tim",
        hint: "Pesanan tim sudah lunas. Pantau contoh desain dan pengiriman.",
        actionLabel: "Lihat pesanan",
        href: `/merch/orders/${latestOrder.id}`,
        tone: "ok",
      }
    }
  }

  const memberCount = Number(team.member_count || 0)
  const totalQty = Number(team.total_qty || 0)
  const targetQty = Number(team.target_qty || 0)

  if (memberCount <= 0) {
    return {
      label: "Ajak anggota masuk tim",
      hint: "Bagikan tautan undangan atau tambah anggota terlebih dahulu.",
      actionLabel: "Undang anggota",
      href: teamHref,
      tone: "lime",
    }
  }
  if (!team.locked) {
    return {
      label: "Kunci daftar pemain",
      hint: `${totalQty}/${targetQty} pcs terisi. Kunci daftar saat semua anggota sudah masuk.`,
      actionLabel: "Kelola tim",
      href: teamHref,
      tone: "warn",
    }
  }
  if (!team.approved_at) {
    return {
      label: "Menunggu persetujuan harga",
      hint: "Daftar pemain terkunci. Pilih pembuat dan setujui harga tim.",
      actionLabel: "Setujui harga",
      href: teamHref,
      tone: "warn",
    }
  }
  return {
    label: "Lanjut buat pesanan & bayar",
    hint: "Harga tim sudah disetujui. Buat penawaran resmi lalu bayar.",
    actionLabel: "Buat pesanan",
    href: teamHref,
    tone: "ok",
  }
}
