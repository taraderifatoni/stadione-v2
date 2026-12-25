// Aturan pesanan banyak mitra jersey (Tara, 26 Des 2026). Fungsi murni tanpa akses database,
// jadi mudah diuji. Salinan hitungan tanggalnya ada di SQL: merch_ready_at().

/** Pesanan jersey minimal 5 pcs; tidak ada pesanan satuan. */
export const MIN_ORDER_QTY = 5
/** Nego hanya untuk pesanan lebih dari 12 pcs (13 ke atas). */
export const NEGOTIATION_MIN_QTY = 13
export const STANDARD_DAYS = 10
/** Batas jam konfirmasi (WIB). Mulai jam ini, hitungan mulai besok. */
export const CUTOFF_HOUR_WIB = 16
/** Biaya kilat: 25% dari nilai pesanan; 20 poin untuk mitra, 5 poin untuk Stadione. Tidak bisa dinego. */
export const RUSH_PCT = 25
export const RUSH_PARTNER_PCT = 20
export const RUSH_PLATFORM_PCT = 5
/** Pembeli pesan susulan satuan tanpa tambahan biaya bila masih dalam 3 hari sejak mitra menerima. Angka ini bisa diubah admin. */
export const DEFAULT_FOLLOWUP_FREE_DAYS = 3
export const DEFAULT_FOLLOWUP_SURCHARGE_PCT = 20
/** Potongan keterlambatan bila pembeli tidak setuju jadwal baru: persen per hari kerja, maksimal. Bisa diubah admin. */
export const DEFAULT_LATE_PCT_PER_DAY = 5
export const DEFAULT_LATE_MAX_PCT = 25

/** Mitra punya 24 jam untuk menerima atau menolak. */
export const DECISION_HOURS = 24
/** Nego: paling banyak dua putaran, 24 jam per jawaban, harga sepakat dikunci 48 jam. */
export const NEGOTIATION_MAX_ROUNDS = 2
export const NEGOTIATION_ANSWER_HOURS = 24
export const NEGOTIATION_LOCK_HOURS = 48
/** Dana mitra baru bisa dicairkan sekian hari setelah barang diterima. */
export const PAYOUT_DELAY_DAYS = 3

const WIB_MS = 7 * 3600_000
const DAY_MS = 86_400_000

/** Tanggal dan jam dinding WIB dari sebuah waktu UTC. */
function wibParts(t: Date) {
  const w = new Date(t.getTime() + WIB_MS)
  return { y: w.getUTCFullYear(), m: w.getUTCMonth(), d: w.getUTCDate(), h: w.getUTCHours() }
}
const ymd = (utcMs: number) => new Date(utcMs).toISOString().slice(0, 10)
const parseYmd = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))

/** Hari yang dihitung: bukan Minggu dan bukan tanggal merah. Sabtu dihitung. */
export function isCountable(day: string, holidays: ReadonlySet<string>): boolean {
  return new Date(parseYmd(day)).getUTCDay() !== 0 && !holidays.has(day)
}
/** `n` hari yang dihitung setelah `from` (tanggal sendiri tidak ikut). */
export function addWorkDays(from: string, n: number, holidays: ReadonlySet<string>): string {
  let t = parseYmd(from), left = n
  while (left > 0) { t += DAY_MS; if (isCountable(ymd(t), holidays)) left-- }
  return ymd(t)
}
/** Jumlah hari yang dihitung di antara `a` (tidak ikut) dan `b` (ikut). */
export function workDaysBetween(a: string, b: string, holidays: ReadonlySet<string>): number {
  let n = 0
  for (let t = parseYmd(a) + DAY_MS; t <= parseYmd(b); t += DAY_MS) if (isCountable(ymd(t), holidays)) n++
  return n
}

/**
 * Tanggal pesanan siap diambil. Hitungan mulai hari konfirmasi (besoknya bila jam 16.00 WIB atau lebih; bila hari itu
 * Minggu atau tanggal merah, mulai hari berikutnya yang dihitung), lalu `days` hari yang dihitung. Tanpa jam ambil tetap.
 * Salinan SQL: merch_ready_on().
 */
export function readyOn(confirmedAt: Date, days: number = STANDARD_DAYS, holidays: ReadonlySet<string> = new Set()): string {
  const p = wibParts(confirmedAt)
  let start = ymd(Date.UTC(p.y, p.m, p.d + (p.h >= CUTOFF_HOUR_WIB ? 1 : 0)))
  while (!isCountable(start, holidays)) start = ymd(parseYmd(start) + DAY_MS)
  return addWorkDays(start, days, holidays)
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

/** Potongan karena telat dan pembeli tidak menyetujui jadwal baru; ditanggung mitra. */
export function lateDeduction(orderValueIdr: number, lateWorkDays: number, pctPerDay = DEFAULT_LATE_PCT_PER_DAY, maxPct = DEFAULT_LATE_MAX_PCT): number {
  const pct = Math.min(maxPct, Math.max(0, lateWorkDays) * pctPerDay)
  return Math.round((Math.max(0, orderValueIdr) * pct) / 100)
}

/** Tahap pesanan untuk tampilan progres seperti lacak paket. Persen naik tiap tahap. */
export const PROGRESS_STAGES = [
  { key: "paid", label: "Pembayaran diterima", pct: 10 },
  { key: "accepted", label: "Mitra menerima pesanan", pct: 20 },
  { key: "proof", label: "Contoh desain disetujui", pct: 35 },
  { key: "in_production", label: "Sedang diproduksi", pct: 55 },
  { key: "qc", label: "Pemeriksaan kualitas", pct: 80 },
  { key: "ready", label: "Pesanan sudah bisa diambil", pct: 90 },
  { key: "shipped", label: "Dikirim", pct: 95 },
  { key: "delivered", label: "Diterima", pct: 100 },
] as const

export function progressOf(f: { decision?: string; production_state?: string; proof_approved_at?: string | null } | null, paid: boolean) {
  if (!paid) return { pct: 0, stage: "Menunggu pembayaran" }
  if (!f) return { pct: 10, stage: PROGRESS_STAGES[0].label }
  if (f.decision !== "accepted") return { pct: 10, stage: "Menunggu mitra menerima pesanan" }
  const st = f.production_state
  if (st === "delivered") return { pct: 100, stage: "Diterima" }
  if (st === "shipped") return { pct: 95, stage: "Dikirim" }
  if (st === "qc") return { pct: 80, stage: "Pemeriksaan kualitas" }
  if (st === "in_production" || st === "qc_failed") return { pct: 55, stage: "Sedang diproduksi" }
  if (f.proof_approved_at) return { pct: 35, stage: "Contoh desain disetujui" }
  return { pct: 20, stage: "Mitra menerima, menunggu persetujuan contoh desain" }
}

/** Pembatalan: uang kembali penuh hanya sebelum produksi dimulai (kain belum dipotong). */
export function canCancel(f: { decision?: string; production_state?: string } | null): boolean {
  if (!f) return true
  return f.production_state === "accepted"
}
