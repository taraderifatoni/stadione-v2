/** Aturan mediasi: jam pilihan untuk pembeli dan tautan rapat yang boleh ditempel admin. Fungsi murni. */
export const MEDIATION_HOURS_WIB = [10, 13, 15] as const
export const MEDIATION_DAYS_AHEAD = 7
export const MEDIATION_REASONS = [
  "Hasil cetak tidak sesuai desain yang disetujui",
  "Ukuran atau jumlah tidak sesuai pesanan",
  "Kualitas bahan atau jahitan bermasalah",
  "Pesanan rusak atau kurang saat diterima",
  "Lainnya",
] as const

const WIB = 7 * 3600 * 1000

/** Pilihan waktu: hari kerja Senin sampai Sabtu (Minggu tidak), mulai besok, jam tetap WIB. Hasil ISO UTC. */
export function mediationSlots(now: Date = new Date(), holidays: Set<string> = new Set()): string[] {
  const out: string[] = []
  const wib = new Date(now.getTime() + WIB)
  const base = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate())
  for (let d = 1; d <= MEDIATION_DAYS_AHEAD; d++) {
    const day = new Date(base + d * 86400000)
    const ymd = day.toISOString().slice(0, 10)
    if (day.getUTCDay() === 0 || holidays.has(ymd)) continue
    for (const h of MEDIATION_HOURS_WIB) out.push(new Date(day.getTime() + h * 3600000 - WIB).toISOString())
  }
  return out
}

export const isOfferedSlot = (iso: string, now: Date = new Date(), holidays: Set<string> = new Set()) =>
  mediationSlots(now, holidays).includes(new Date(iso).toISOString())

/** Hanya tautan Google Meet atau Zoom resmi, tanpa kredensial di URL. */
export function validMeetingUrl(raw: string): boolean {
  let u: URL
  try { u = new URL(raw.trim()) } catch { return false }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return false
  if (u.hostname === "meet.google.com") return /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(u.pathname)
  if (u.hostname === "zoom.us" || u.hostname.endsWith(".zoom.us")) return /^\/(j|my)\/[\w-]+/.test(u.pathname)
  return false
}
