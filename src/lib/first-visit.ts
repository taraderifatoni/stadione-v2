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

/** Isi halaman venue yang menjual layanan (sumber: situs resmi wondher.fit dan halaman Google Maps, 30 Des 2026). */
export interface VenueProfile {
  about: string
  highlights: string[]
  programs: { name: string; text: string }[]
  /** Harga acuan; selalu ditampilkan dengan catatan bahwa harga mengikuti mitra. */
  packages: { name: string; price: string; note?: string }[]
  packagesNote: string
  /** Foto galeri berformat tegak (potret). */
  portraitGallery: boolean
}

export const VENUE_PROFILES: Record<string, VenueProfile> = {
  "wondher-gym": {
    about: "Gym dan studio Pilates khusus perempuan di Yogyakarta. Ruangnya privat dan nyaman, kelas Pilates maksimal 5 orang, dan kamu didampingi trainer perempuan. Semua bisa dimulai tanpa pengalaman.",
    highlights: ["Khusus perempuan", "Kelas Pilates maks. 5 orang", "Trainer perempuan", "Buka setiap hari 06.00 - 21.00", "Rating 4,9 di Google Maps"],
    programs: [
      { name: "Pilates grup", text: "Kelas terjadwal dengan kapasitas kecil, cocok untuk pemula sampai yang sudah rutin." },
      { name: "Private training", text: "Sesi bersama trainer pribadi, sendiri, berdua, atau bertiga, dengan program sesuai tujuanmu dan jadwal fleksibel." },
      { name: "Gym", text: "Area gym khusus perempuan untuk latihan mandiri. Ada paket bulanan sampai tahunan, paket bersama teman, dan harga khusus pelajar dan mahasiswa." },
    ],
    packages: [
      { name: "Pilates 1 sesi", price: "Rp160.000", note: "Promo sesi pertama Rp80.000" },
      { name: "Pilates 3 sesi", price: "Rp400.000", note: "Berlaku 30 hari" },
    ],
    packagesNote: "Harga acuan. Harga dan promo mengikuti Wondher dan bisa berubah; kamu bisa menanyakannya saat kunjungan pertamamu dikonfirmasi.",
    portraitGallery: true,
  },
}

export function venueProfile(slug: string): VenueProfile | undefined {
  return VENUE_PROFILES[slug]
}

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
    `Status: menunggu konfirmasi dari ${venueName}. Pembayaran dilakukan langsung di tempat. Nama dan nomor WhatsApp ini dibagikan ke ${venueName} untuk kunjungan ini.`,
  ].join("\n")
}

export const FIRST_VISIT_SUBJECT_PREFIX = "Kunjungan pertama"
export const isFirstVisitConversation = (c: { topic: string; subject: string }) =>
  c.topic === "member" && c.subject.startsWith(FIRST_VISIT_SUBJECT_PREFIX)

export const VISIT_DECLINE_REASONS = [
  { value: "penuh", label: "Jadwal pada waktu itu penuh" },
  { value: "layanan", label: "Layanan belum tersedia pada waktu itu" },
  { value: "lain", label: "Alasan lain" },
] as const

export type VisitOutcome =
  | { outcome: "confirm" }
  | { outcome: "suggest"; date: string; time: string }
  | { outcome: "decline"; reason: string }

/** Validasi tanggapan dari tempat; kembalikan teks pesan untuk pengunjung dan status percakapan sesudahnya. */
export function visitOutcomeMessage(
  venueName: string, hours: { open: unknown; close: unknown }, b: any, requested: { date?: string; time?: string } = {}, now = new Date(),
): { ok: true; text: string; resolve: boolean } | { ok: false; error: string } {
  if (b?.outcome === "confirm") {
    const when = requested.date && requested.time ? ` pada ${visitDates(now).find((d) => d.value === requested.date)?.label ?? requested.date} pukul ${requested.time} WIB` : " sesuai waktu yang disepakati"
    return { ok: true, resolve: true, text: `Kunjungan pertamamu dikonfirmasi oleh ${venueName}${when}. Pembayaran dilakukan langsung di tempat. Sampai jumpa!` }
  }
  if (b?.outcome === "suggest") {
    const d = visitDates(now).find((x) => x.value === b?.date)
    if (!d) return { ok: false, error: "Pilih tanggal yang tersedia" }
    if (!visitSlots(hours.open, hours.close).includes(b?.time)) return { ok: false, error: "Pilih jam dalam jam buka" }
    return { ok: true, resolve: false, text: `${venueName} mengusulkan waktu lain: ${d.label} pukul ${b.time} WIB. Balas pesan ini bila setuju, atau usulkan waktu yang cocok untukmu.` }
  }
  if (b?.outcome === "decline") {
    const r = VISIT_DECLINE_REASONS.find((x) => x.value === b?.reason)
    if (!r) return { ok: false, error: "Pilih alasan" }
    return { ok: true, resolve: true, text: `Maaf, ${venueName} belum bisa menerima kunjungan pertama pada waktu yang diminta (${r.label.toLowerCase()}). kamu bisa mengajukan lagi dengan waktu lain.` }
  }
  return { ok: false, error: "Tanggapan tidak dikenal" }
}
