export interface FitnessVenueLike {
  id: string
  active_domains?: unknown
}

const PERIOD_UNITS: Record<string, string> = {
  monthly: "bulan",
  month: "bulan",
  bulanan: "bulan",
  quarterly: "3 bulan",
  quarter: "3 bulan",
  "3_months": "3 bulan",
  triwulan: "3 bulan",
  semi_annual: "6 bulan",
  semiannual: "6 bulan",
  "6_months": "6 bulan",
  semester: "6 bulan",
  yearly: "tahun",
  annual: "tahun",
  year: "tahun",
  tahunan: "tahun",
  weekly: "minggu",
  week: "minggu",
  mingguan: "minggu",
  daily: "hari",
  day: "hari",
  harian: "hari",
}

const PERIOD_LABELS: Record<string, string> = {
  monthly: "Bulanan",
  month: "Bulanan",
  bulanan: "Bulanan",
  quarterly: "3 Bulan",
  quarter: "3 Bulan",
  "3_months": "3 Bulan",
  triwulan: "3 Bulan",
  semi_annual: "6 Bulan",
  semiannual: "6 Bulan",
  "6_months": "6 Bulan",
  semester: "6 Bulan",
  yearly: "Tahunan",
  annual: "Tahunan",
  year: "Tahunan",
  tahunan: "Tahunan",
  weekly: "Mingguan",
  week: "Mingguan",
  mingguan: "Mingguan",
  daily: "Harian",
  day: "Harian",
  harian: "Harian",
}

const KNOWN_BENEFIT_LABELS: Record<string, string> = {
  gym_access: "Akses penuh area gym",
  locker: "Loker pribadi",
  group_class: "Kelas grup termasuk",
  sauna: "Akses sauna & pemulihan",
  pool: "Akses kolam renang",
  towel: "Handuk latihan gratis",
  parking: "Parkir gratis",
  wifi: "Wi-Fi cepat",
  shower: "Ruang bilas air hangat",
  body_assessment: "Cek komposisi tubuh",
  cardio_zone: "Akses penuh zona kardio",
}

function normalizeCycleKey(cycle: string | null | undefined): string {
  return (cycle ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_")
}

function humanizeKey(key: string): string {
  const cleaned = key.trim().replace(/[_-]+/g, " ")
  if (!cleaned) return ""
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

/** Format nominal rupiah secara deterministik, mis. 250000 -> "Rp 250.000". */
export function formatRupiahAmount(amount: number | string | null | undefined): string {
  const parsed = typeof amount === "number" ? amount : Number(amount ?? 0)
  if (!Number.isFinite(parsed) || parsed <= 0) return "Rp 0"
  const rounded = Math.round(parsed)
  const formatted = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  return `Rp ${formatted}`
}

/** Format satuan periode tagihan untuk tampilan harga, mis. "monthly" -> "bulan". */
export function formatBillingPeriod(billingCycle: string | null | undefined): string {
  const key = normalizeCycleKey(billingCycle)
  return PERIOD_UNITS[key] ?? "periode"
}

/** Format label periode singkat untuk lencana/ringkasan, mis. "monthly" -> "Bulanan". */
export function formatBillingLabel(billingCycle: string | null | undefined): string {
  const key = normalizeCycleKey(billingCycle)
  return PERIOD_LABELS[key] ?? "Reguler"
}

/** Format harga lengkap beserta periode, mis. "Rp 250.000 / bulan". */
export function formatPlanPrice(
  price: number | string | null | undefined,
  billingCycle: string | null | undefined
): string {
  return `${formatRupiahAmount(price)} / ${formatBillingPeriod(billingCycle)}`
}

/** Format ringkasan paket kunjungan, mis. "5x kunjungan · Berlaku 60 hari". */
export function formatVisitPackageMeta(
  visitCount: number | string | null | undefined,
  validityDays: number | string | null | undefined
): string {
  const visits = Math.max(0, Math.round(Number(visitCount ?? 0) || 0))
  const days = Math.max(0, Math.round(Number(validityDays ?? 0) || 0))
  const parts: string[] = []
  if (visits > 0) parts.push(`${visits}x kunjungan`)
  if (days > 0) parts.push(`Berlaku ${days} hari`)
  return parts.join(" · ")
}

function extractBenefitsFromRecord(record: Record<string, unknown>): string[] {
  const out: string[] = []
  for (const [rawKey, value] of Object.entries(record)) {
    if (value === false || value === null || value === undefined || value === 0 || value === "") {
      continue
    }
    const key = normalizeCycleKey(rawKey)
    if (key === "pt_sessions") {
      if (typeof value === "number" && value > 0) {
        out.push(`${value} sesi personal trainer`)
      } else if (value === true) {
        out.push("Sesi personal trainer termasuk")
      } else if (typeof value === "string" && value.trim()) {
        out.push(`${value.trim()} sesi personal trainer`)
      }
      continue
    }
    if (key === "guest_pass") {
      if (typeof value === "number" && value > 0) {
        out.push(`${value}x tiket tamu`)
      } else if (value === true) {
        out.push("Tiket tamu termasuk")
      }
      continue
    }
    if (key === "freeze_days") {
      if (typeof value === "number" && value > 0) {
        out.push(`Bekukan keanggotaan hingga ${value} hari`)
      } else if (value === true) {
        out.push("Bisa bekukan keanggotaan")
      }
      continue
    }

    const knownLabel = KNOWN_BENEFIT_LABELS[key]
    if (knownLabel) {
      if (value === true) {
        out.push(knownLabel)
      } else if (typeof value === "number" || typeof value === "string") {
        out.push(`${knownLabel}: ${String(value).trim()}`)
      }
      continue
    }

    const label = humanizeKey(rawKey)
    if (!label) continue
    if (value === true) {
      out.push(label)
    } else if (typeof value === "number" || typeof value === "string") {
      out.push(`${label}: ${String(value).trim()}`)
    }
  }
  return out
}

/** Ubah berbagai bentuk data manfaat paket (array, objek, atau JSON string) menjadi daftar teks rapi. */
export function formatPlanBenefits(benefits: unknown): string[] {
  if (benefits === null || benefits === undefined) return []

  let source: unknown = benefits
  if (typeof source === "string") {
    const trimmed = source.trim()
    if (!trimmed) return []
    try {
      source = JSON.parse(trimmed)
    } catch {
      return [trimmed]
    }
  }

  if (Array.isArray(source)) {
    const out: string[] = []
    for (const item of source) {
      if (typeof item === "string") {
        const text = item.trim()
        if (text) out.push(text)
      } else if (item && typeof item === "object") {
        const candidate =
          (item as Record<string, unknown>).label ??
          (item as Record<string, unknown>).name ??
          (item as Record<string, unknown>).text
        if (typeof candidate === "string" && candidate.trim()) {
          out.push(candidate.trim())
        }
      }
    }
    return out
  }

  if (source && typeof source === "object") {
    return extractBenefitsFromRecord(source as Record<string, unknown>)
  }

  return []
}

/** Saring venue dengan domain membership; kembali ke seluruh daftar bila belum ada yang bertanda membership. */
export function selectFitnessVenues<T extends FitnessVenueLike>(venues: T[]): T[] {
  const gyms = venues.filter(
    (v) => Array.isArray(v.active_domains) && v.active_domains.includes("membership")
  )
  return gyms.length > 0 ? gyms : venues
}
