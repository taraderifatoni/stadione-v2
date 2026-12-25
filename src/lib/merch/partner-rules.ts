// Aturan pesanan banyak mitra jersey (Tara, 26 Des 2026). Fungsi murni tanpa akses database,
// jadi mudah diuji. Salinan hitungan tanggalnya ada di SQL: merch_ready_at().

/** Pesanan jersey minimal 5 pcs; tidak ada pesanan satuan. */
export const MIN_ORDER_QTY = 5
/** Nego hanya untuk pesanan lebih dari 12 pcs (13 ke atas). */
export const NEGOTIATION_MIN_QTY = 13
export const STANDARD_DAYS = 10
/** Batas jam konfirmasi (WIB). Mulai jam ini, hitungan mulai besok. */
export const CUTOFF_HOUR_WIB = 16
export const PICKUP_HOUR_WIB = 10
/** Biaya kilat: 25% dari nilai pesanan; 20 poin untuk mitra, 5 poin untuk Stadione. Tidak bisa dinego. */
export const RUSH_PCT = 25
export const RUSH_PARTNER_PCT = 20
export const RUSH_PLATFORM_PCT = 5
/** Mitra punya 24 jam untuk menerima atau menolak. */
export const DECISION_HOURS = 24
/** Nego: paling banyak dua putaran, 24 jam per jawaban, harga sepakat dikunci 48 jam. */
export const NEGOTIATION_MAX_ROUNDS = 2
export const NEGOTIATION_ANSWER_HOURS = 24
export const NEGOTIATION_LOCK_HOURS = 48
/** Dana mitra baru bisa dicairkan sekian hari setelah barang diterima. */
export const PAYOUT_DELAY_DAYS = 3

const WIB_MS = 7 * 3600_000

/** Tanggal dan jam dinding WIB dari sebuah waktu UTC. */
function wibParts(t: Date) {
  const w = new Date(t.getTime() + WIB_MS)
  return { y: w.getUTCFullYear(), m: w.getUTCMonth(), d: w.getUTCDate(), h: w.getUTCHours() }
}

/**
 * Waktu barang siap diambil: hitungan hari mulai dari hari konfirmasi (atau besoknya bila jam 16.00 WIB atau lebih),
 * ditambah `days` hari kalender, siap jam 10.00 WIB. Semua hari dihitung (Minggu dan tanggal merah belum dikecualikan).
 */
export function readyAt(confirmedAt: Date, days: number = STANDARD_DAYS): Date {
  const p = wibParts(confirmedAt)
  const startOffset = p.h >= CUTOFF_HOUR_WIB ? 1 : 0
  const wallMs = Date.UTC(p.y, p.m, p.d + startOffset + days, PICKUP_HOUR_WIB, 0, 0)
  return new Date(wallMs - WIB_MS)
}

export interface RushFee { total: number; partner: number; platform: number }
export function rushFee(orderValueIdr: number): RushFee {
  const base = Math.max(0, Math.round(orderValueIdr))
  const total = Math.round((base * RUSH_PCT) / 100)
  const partner = Math.round((base * RUSH_PARTNER_PCT) / 100)
  return { total, partner, platform: total - partner }
}

/** Kilat sah bila mitra mengaktifkannya dan hari yang diminta di antara batas tercepat mitra dan standar. */
export function rushAllowed(days: number, rushMinDays: number | null | undefined, standardDays: number = STANDARD_DAYS): boolean {
  if (rushMinDays == null) return false
  return Number.isInteger(days) && days >= rushMinDays && days < standardDays
}

export function qtyError(qty: number): string | null {
  if (!Number.isInteger(qty) || qty < MIN_ORDER_QTY) return `Pesanan jersey minimal ${MIN_ORDER_QTY} pcs`
  return null
}

export function canNegotiate(qty: number): boolean {
  return Number.isInteger(qty) && qty >= NEGOTIATION_MIN_QTY
}

export type NegoStatus = "offered" | "countered" | "accepted" | "declined" | "expired" | "used"
export interface NegoView {
  status: NegoStatus; round: number; list_unit_idr: number; offer_unit_idr: number
  counter_unit_idr: number | null
}

/** Cek tawaran pembeli. Harga tidak boleh di bawah 50% harga daftar supaya tidak sekadar iseng. */
export function validateOffer(listUnit: number, offerUnit: number): string | null {
  if (!Number.isInteger(offerUnit) || offerUnit <= 0) return "Harga tawaran tidak valid"
  if (offerUnit >= listUnit) return "Tawaran harus di bawah harga daftar. Bila setuju harga daftar, langsung pesan saja."
  if (offerUnit * 2 < listUnit) return "Tawaran terlalu rendah. Coba mulai dari kisaran yang masuk akal."
  return null
}

/**
 * Jawaban mitra atas tawaran. `floor` adalah harga terendah rahasia mitra: tawaran di atasnya langsung diterima,
 * balasan tidak pernah di bawahnya, dan di putaran terakhir mitra hanya bisa menerima atau menolak.
 */
export function partnerAnswerError(
  n: Pick<NegoView, "status" | "round" | "list_unit_idr" | "offer_unit_idr">,
  action: "accept" | "counter" | "decline", counter: number | null, floor: number | null,
): string | null {
  if (n.status !== "offered") return "Tawaran ini sudah dijawab"
  if (action === "accept" || action === "decline") return null
  if (n.round >= NEGOTIATION_MAX_ROUNDS) return "Ini putaran terakhir: terima atau tolak"
  if (!Number.isInteger(counter) || (counter as number) <= n.offer_unit_idr) return "Balasan harus lebih tinggi dari tawaran pembeli"
  if ((counter as number) >= n.list_unit_idr) return "Balasan harus di bawah harga daftar"
  if (floor != null && (counter as number) < floor) return "Balasan tidak boleh di bawah harga terendah Anda"
  return null
}

/** Otomatis diterima bila tawaran sudah memenuhi harga terendah rahasia mitra. */
export function autoAccepts(offerUnit: number, floor: number | null): boolean {
  return floor != null && offerUnit >= floor
}
