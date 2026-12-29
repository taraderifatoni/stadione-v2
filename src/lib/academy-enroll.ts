export const GENDERS = [
  { value: "male", label: "Laki-laki" },
  { value: "female", label: "Perempuan" },
] as const

/** Siapa yang mengisi formulir. */
export const FILLERS = [
  { value: "pemain", label: "Saya pemainnya" },
  { value: "wali", label: "Orang tua / wali" },
] as const

export const RELATIONSHIPS = [
  { value: "ayah", label: "Ayah" },
  { value: "ibu", label: "Ibu" },
  { value: "wali", label: "Wali" },
] as const

export const ADULT_AGE = 18

export interface AgeRange { min: number; max: number | null }
/** Program tanpa batas usia tertulis: usia sekolah seperti sebelumnya. */
export const DEFAULT_RANGE: AgeRange = { min: 3, max: 18 }
const OPEN_ENDED_MAX_AGE = 100

/** "11-17+" -> mulai 11 tahun tanpa batas atas; "11-17" -> 11 sampai 17; "U-12" -> sampai 12; selain itu usia sekolah. */
export function parseAgeRange(text?: string | null): AgeRange {
  const t = (text ?? "").trim()
  let m = /^(\d{1,2})\s*-\s*(\d{1,2})(\+?)$/.exec(t)
  if (m) { const lo = Number(m[1]), hi = Number(m[2]); return lo <= hi ? { min: lo, max: m[3] ? null : hi } : DEFAULT_RANGE }
  m = /^(\d{1,2})\s*\+$/.exec(t)
  if (m) return { min: Number(m[1]), max: null }
  m = /^U-?(\d{1,2})$/i.exec(t)
  if (m) return { min: DEFAULT_RANGE.min, max: Number(m[1]) }
  return DEFAULT_RANGE
}

/** Usia penuh pada tanggal `today` (YYYY-MM-DD), atau null bila tanggal tidak valid. */
export function ageOn(birthDate: string, today: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null
  const by = Number(birthDate.slice(0, 4)), ty = Number(today.slice(0, 4))
  const age = ty - by - (today.slice(5) < birthDate.slice(5) ? 1 : 0)
  return Number.isFinite(age) && age >= 0 ? age : null
}

export function ageInRange(age: number, range: AgeRange): boolean {
  return age >= range.min && age <= (range.max ?? OPEN_ENDED_MAX_AGE)
}

/** Daftar tahun lahir yang masuk akal untuk rentang usia program, terbaru lebih dulu. */
export function birthYears(range: AgeRange, thisYear: number): number[] {
  const newest = thisYear - range.min
  const oldest = thisYear - (range.max ?? 60) - 1 // usia `max` penuh bisa lahir hingga setahun lebih awal
  const out: number[] = []
  for (let y = newest; y >= oldest; y--) out.push(y)
  return out
}

/** Kelompok umur (U-xx) dari tanggal lahir pada tanggal `today`, atau null bila di luar rentang program. */
export function ageGroupFromBirthDate(birthDate: string, today: string, range: AgeRange = DEFAULT_RANGE): string | null {
  const age = ageOn(birthDate, today)
  if (age === null || !ageInRange(age, range)) return null
  return `U-${age + 1}`
}

export interface EnrollInput {
  programId: string
  childName: string
  birthDate: string
  gender: string
  filler: "pemain" | "wali"
  /** 'pemain' bila pemain mengisi sendiri; selain itu hubungan wali dengan pemain. */
  relationship: string
  contactWhatsapp?: string
  guardianName?: string
}

/** Nomor WhatsApp Indonesia -> 62xxxxxxxxxx, atau null. */
export function normalizeWhatsapp(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const m = /^(?:\+?62|0)(8\d{7,12})$/.exec(raw.replace(/[\s().-]/g, ""))
  return m ? `62${m[1]}` : null
}

const NAME_RE = /^[\p{L}\p{M}' .-]+$/u
const cleanName = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "")

/**
 * Validasi pendaftaran. `interest`: program mode minat (tanpa bayar) yang wajib punya nomor kontak.
 * Aturan: pemain 18 tahun ke atas boleh mengisi sendiri. Pemain di bawah 18 boleh mengirim minat sendiri
 * asal menyebut nama dan WhatsApp orang tua/wali; pendaftaran berbayar untuk mereka dilakukan orang tua/wali.
 */
export function validateEnrollInput(
  b: any, today: string, range: AgeRange = DEFAULT_RANGE, opts: { interest?: boolean } = {},
): { ok: true; value: EnrollInput } | { ok: false; error: string } {
  const childName = cleanName(b?.childName)
  if (childName.length < 2 || childName.length > 80) return { ok: false, error: "Nama 2-80 karakter" }
  if (!NAME_RE.test(childName)) return { ok: false, error: "Nama hanya boleh huruf" }
  if (typeof b?.programId !== "string" || !/^[0-9a-f-]{36}$/i.test(b.programId)) return { ok: false, error: "Program tidak valid" }
  const age = ageOn(String(b?.birthDate || ""), today)
  if (age === null || !ageInRange(age, range)) {
    const lo = range.min, hi = range.max
    return { ok: false, error: hi === null ? `Program ini untuk usia ${lo} tahun ke atas` : `Program ini untuk usia ${lo}-${hi} tahun` }
  }
  if (!GENDERS.some((g) => g.value === b?.gender)) return { ok: false, error: "Pilih jenis kelamin" }
  const filler = FILLERS.find((f) => f.value === b?.filler)?.value
  if (!filler) return { ok: false, error: "Pilih siapa yang mengisi" }

  const wa = b?.contactWhatsapp ? normalizeWhatsapp(b.contactWhatsapp) : null
  if (b?.contactWhatsapp && !wa) return { ok: false, error: "Nomor WhatsApp tidak valid" }
  if (opts.interest && !wa) return { ok: false, error: "Isi nomor WhatsApp yang bisa dihubungi" }

  if (filler === "wali") {
    if (!RELATIONSHIPS.some((r) => r.value === b?.relationship)) return { ok: false, error: "Pilih hubungan dengan pemain" }
    return { ok: true, value: { programId: b.programId, childName, birthDate: b.birthDate, gender: b.gender, filler, relationship: b.relationship, ...(wa ? { contactWhatsapp: wa } : {}) } }
  }

  // Pemain mengisi sendiri.
  let guardianName: string | undefined
  if (age < ADULT_AGE) {
    if (!opts.interest) return { ok: false, error: "Pendaftaran berbayar untuk pemain di bawah 18 tahun dilakukan oleh orang tua atau wali" }
    guardianName = cleanName(b?.guardianName)
    if (guardianName.length < 2 || guardianName.length > 80 || !NAME_RE.test(guardianName)) return { ok: false, error: "Isi nama orang tua atau wali" }
  }
  return { ok: true, value: { programId: b.programId, childName, birthDate: b.birthDate, gender: b.gender, filler, relationship: "pemain", ...(wa ? { contactWhatsapp: wa } : {}), ...(guardianName ? { guardianName } : {}) } }
}

/** "2027-02-01" -> "Mulai 1 Februari 2027"; kosong bila tanggal belum ada atau tidak valid. */
export function startLabel(d?: string | null): string {
  if (!d) return ""
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d)
  if (!m) return ""
  const bulan = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"]
  const mi = Number(m[2]) - 1
  if (mi < 0 || mi > 11) return ""
  return `Mulai ${Number(m[3])} ${bulan[mi]} ${m[1]}`
}
