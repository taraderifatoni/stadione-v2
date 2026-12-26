/**
 * "Booking kunjungan pertama": permintaan kunjungan pertama ke gym yang punya sistem booking dan pembayaran sendiri.
 * Stadione hanya meneruskan permintaan ke admin (kotak masuk CS); konfirmasi dan pembayaran terjadi di tempatnya.
 */
export interface FirstVisitVenue {
  slug: string
  /** Layanan yang bisa dipilih. */
  kinds: { value: string; label: string }[]
  womenOnly: boolean
}

export const FIRST_VISIT_VENUES: FirstVisitVenue[] = [
  { slug: "wondher-gym", womenOnly: true, kinds: [{ value: "gym", label: "Gym" }, { value: "pilates", label: "Pilates" }] },
]

export function firstVisitConfig(slug: string): FirstVisitVenue | undefined {
  return FIRST_VISIT_VENUES.find((v) => v.slug === slug)
}

const WIB_MS = 7 * 3600 * 1000
const DAYS_AHEAD = 14
const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]

/** Pilihan tanggal: besok sampai 14 hari ke depan (waktu WIB). */
export function visitDates(now = new Date()): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = []
  for (let i = 1; i <= DAYS_AHEAD; i++) {
    const d = new Date(now.getTime() + WIB_MS + i * 86_400_000)
    out.push({
      value: d.toISOString().slice(0, 10),
      label: `${DAY_NAMES[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`,
    })
  }
  return out
}

/** Pilihan jam mulai tiap jam penuh, dari jam buka sampai satu jam sebelum tutup. Kosong bila jam buka tidak diketahui. */
export function visitSlots(open: unknown, close: unknown): string[] {
  const o = hourOf(open), c = hourOf(close)
  if (o === null || c === null || c <= o) return []
  const out: string[] = []
  for (let h = o; h < c; h++) out.push(`${String(h).padStart(2, "0")}:00`)
  return out
}

function hourOf(v: unknown): number | null {
  const m = typeof v === "string" ? /^(\d{1,2}):(\d{2})$/.exec(v) : null
  return m ? Number(m[1]) : null
}

/** Nomor WhatsApp Indonesia -> bentuk 62xxxxxxxxxx, atau null bila tidak valid. */
export function normalizeWhatsapp(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const digits = raw.replace(/[\s().-]/g, "")
  const m = /^(?:\+?62|0)(8\d{7,12})$/.exec(digits)
  return m ? `62${m[1]}` : null
}

export interface FirstVisitInput { kind: string; date: string; time: string; name: string; whatsapp: string }

export function validateFirstVisit(
  cfg: FirstVisitVenue, hours: { open: unknown; close: unknown }, b: any, now = new Date(),
): { ok: true; value: FirstVisitInput } | { ok: false; error: string } {
  const kind = cfg.kinds.find((k) => k.value === b?.kind)
  if (!kind) return { ok: false, error: "Pilih layanan" }
  if (!visitDates(now).some((d) => d.value === b?.date)) return { ok: false, error: "Pilih tanggal yang tersedia" }
  if (!visitSlots(hours.open, hours.close).includes(b?.time)) return { ok: false, error: "Pilih jam dalam jam buka" }
  const name = typeof b?.name === "string" ? b.name.trim().replace(/\s+/g, " ") : ""
  if (name.length < 2 || name.length > 80 || !/^[\p{L}\p{M}' .-]+$/u.test(name)) return { ok: false, error: "Isi nama dengan huruf, 2-80 karakter" }
  const wa = normalizeWhatsapp(b?.whatsapp)
  if (!wa) return { ok: false, error: "Nomor WhatsApp tidak valid" }
  return { ok: true, value: { kind: kind.label, date: b.date, time: b.time, name, whatsapp: wa } }
}

/** Isi pesan pertama untuk admin. */
export function firstVisitMessage(venueName: string, v: FirstVisitInput): string {
  const label = visitDates().find((d) => d.value === v.date)?.label ?? v.date
  return [
    `Permintaan booking kunjungan pertama di ${venueName}`,
    `Layanan: ${v.kind}`,
    `Tanggal: ${label} (${v.date})`,
    `Jam: ${v.time} WIB`,
    `Nama: ${v.name}`,
    `WhatsApp: +${v.whatsapp}`,
    "Status: menunggu konfirmasi. Pembayaran dilakukan langsung di tempat. Data ini belum dikirim ke pihak tempat.",
  ].join("\n")
}
