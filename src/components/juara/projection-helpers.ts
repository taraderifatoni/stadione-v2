import type {
  MonthlyProjectionDTO,
  RoleSafeProjectionDTO,
  ScrResult,
} from "@/lib/juara/projection/types"
import type { MoneyDTO } from "@/lib/juara/w07/money"

export const W08_POLICY_VERSION_UI = "w08-monthly-projection-v1"
export const W08_MODEL_VERSION_UI = "w08-monthly-model-v1"
export const W08_MAX_HORIZON_UI = 120
export const SAMPLE_CLUB_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"

export interface ProjectionIssueDTO {
  code: string
  path: string
  message: string
}

export type ProjectionPreviewApiSuccess = RoleSafeProjectionDTO & {
  ok: true
  previewOnly: true
}

export interface ProjectionPreviewApiError {
  ok: false
  error: string
  code: string
  issues?: ProjectionIssueDTO[]
}

export type ProjectionPreviewApiResponse =
  | ProjectionPreviewApiSuccess
  | ProjectionPreviewApiError

export function isFullProjectionResponse(
  res: ProjectionPreviewApiSuccess
): res is { ok: true; previewOnly: true; role: "OWN" | "CEO" | "FIN"; projection: MonthlyProjectionDTO } {
  return "projection" in res && typeof res.projection === "object" && res.projection !== null
}

/**
 * Exact BigInt formatter for W07 MoneyDTO (scale 2 = cents of IDR).
 * Never converts amountMinor through JS Number.
 */
export function formatIdrMoney(money: MoneyDTO | undefined | null): string {
  if (!money || typeof money.amountMinor !== "string") return "—"
  try {
    const raw = BigInt(money.amountMinor)
    const negative = raw < BigInt(0)
    const abs = negative ? -raw : raw
    const whole = abs / BigInt(100)
    const cents = abs % BigInt(100)
    const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")
    const sign = negative ? "-" : ""
    if (cents === BigInt(0)) {
      return `${sign}Rp ${wholeStr}`
    }
    return `${sign}Rp ${wholeStr},${cents.toString().padStart(2, "0")}`
  } catch {
    return "—"
  }
}

/** Exact BigInt formatter for basis points (e.g. "4000" -> "40,00%"). */
export function formatBpsPercent(bps: string | number | undefined | null): string {
  if (bps === undefined || bps === null) return "—"
  try {
    const raw = typeof bps === "number" ? BigInt(Math.trunc(bps)) : BigInt(bps)
    const negative = raw < BigInt(0)
    const abs = negative ? -raw : raw
    const whole = abs / BigInt(100)
    const frac = abs % BigInt(100)
    const sign = negative ? "-" : ""
    return `${sign}${whole.toString()},${frac.toString().padStart(2, "0")}%`
  } catch {
    return "—"
  }
}

const PERIOD_RE = /^(\d{4})-(0[1-9]|1[0-2])$/
const DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
    return leap ? 29 : 28
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

/** Computes YYYY-MM-DD calendar month-end for startPeriod + (horizonMonths - 1). */
export function computeAsOfMonthEnd(startPeriod: string, horizonMonths: number): string | null {
  const match = PERIOD_RE.exec(startPeriod.trim())
  if (!match) return null
  if (!Number.isInteger(horizonMonths) || horizonMonths < 1 || horizonMonths > W08_MAX_HORIZON_UI) {
    return null
  }
  const startYear = Number(match[1])
  const startMonth = Number(match[2])
  const absMonth = startYear * 12 + (startMonth - 1) + (horizonMonths - 1)
  const endYear = Math.floor(absMonth / 12)
  const endMonth = (absMonth % 12) + 1
  if (endYear < 1 || endYear > 9999) return null
  const lastDay = daysInMonth(endYear, endMonth)
  return `${String(endYear).padStart(4, "0")}-${pad2(endMonth)}-${pad2(lastDay)}`
}

/** Computes horizon month count from startPeriod (YYYY-MM) and asOfDate (YYYY-MM-DD). */
export function deriveHorizonMonths(startPeriod: string, asOfDate: string): number | null {
  const sm = PERIOD_RE.exec(startPeriod.trim())
  const dm = DATE_RE.exec(asOfDate.trim())
  if (!sm || !dm) return null
  const sy = Number(sm[1])
  const sMo = Number(sm[2])
  const ey = Number(dm[1])
  const eMo = Number(dm[2])
  const eDay = Number(dm[3])
  if (eDay > daysInMonth(ey, eMo)) return null
  const months = (ey - sy) * 12 + (eMo - sMo) + 1
  return months >= 1 ? months : null
}

/** True when YYYY-MM-DD is a valid calendar date and the exact last day of its month. */
export function isCalendarMonthEnd(dateStr: string): boolean {
  const dm = DATE_RE.exec(dateStr.trim())
  if (!dm) return false
  const year = Number(dm[1])
  const month = Number(dm[2])
  const day = Number(dm[3])
  return day === daysInMonth(year, month)
}

export interface ErrorDescription {
  title: string
  guidance: string
  tone: "danger" | "warning"
}

const ERROR_CODE_MAP: Record<string, ErrorDescription> = {
  SUPERSEDES_UNSUPPORTED: {
    title: "Event supersedes belum didukung di W08 v1",
    guidance:
      "Hapus properti supersedes dari event W07 atau kirim versi event final yang berdiri sendiri. Modul proyeksi v1 menolak rantai supersedes secara eksplisit.",
    tone: "danger",
  },
  INVALID_AS_OF_MONTH_END: {
    title: "Tanggal as-of bukan akhir bulan kalender",
    guidance:
      "Gunakan tanggal hari terakhir bulan (contoh: 2026-07-31, 2026-08-31, atau 2026-02-28). Gunakan kontrol Horizon untuk menghitung akhir bulan secara otomatis.",
    tone: "danger",
  },
  INVALID_HORIZON: {
    title: "Rentang horizon proyeksi tidak valid",
    guidance:
      "Pastikan periode mulai (YYYY-MM) tidak melewati bulan as-of dan panjang horizon berada antara 1 hingga 120 bulan.",
    tone: "danger",
  },
  UNSUPPORTED_POLICY_VERSION: {
    title: "Versi kebijakan (policyVersion) tidak didukung",
    guidance: `Gunakan policyVersion "${W08_POLICY_VERSION_UI}" pada payload proyeksi.`,
    tone: "danger",
  },
  UNSUPPORTED_MODEL_VERSION: {
    title: "Versi model (modelVersion) tidak didukung",
    guidance: `Gunakan modelVersion "${W08_MODEL_VERSION_UI}" pada payload dan modelPolicy.`,
    tone: "danger",
  },
  UNKNOWN_TREATMENT: {
    title: "Perlakuan biaya (costTreatments) belum lengkap",
    guidance:
      "Setiap eventId di daftar events wajib memiliki entri perlakuan biaya di modelPolicy.costTreatments (NONE, EXPENSE, atau CAPITALIZE).",
    tone: "danger",
  },
  INVALID_TREATMENT_MATRIX: {
    title: "Kombinasi perlakuan biaya tidak sesuai kebijakan",
    guidance:
      "Periksa kesesuaian cashClass, flowKind, revenue, dan jenis costTreatments (misalnya jadwal amortisasi CAPITALIZE harus valid dan tidak melanggar aturan v1).",
    tone: "danger",
  },
  INVALID_SCR_POLICY: {
    title: "Konfigurasi kebijakan SCR tidak valid",
    guidance:
      "Pastikan scrThresholdsBps memakai integer basis points 0–10000 dengan greenMax <= yellowMax, dan arus pendanaan (FINANCING) tidak ditandai sebagai revenue/denominator SCR.",
    tone: "danger",
  },
  NO_OPENING_NBV: {
    title: "Amortisasi tanpa nilai buku awal (Opening NBV)",
    guidance:
      "Jadwal kapitalisasi tidak boleh dimulai sebelum periode awal horizon pada v1 karena saldo NBV awal tidak didukung.",
    tone: "danger",
  },
  DUPLICATE_IDENTITY: {
    title: "Ditemukan eventId duplikat",
    guidance: "Setiap event dalam daftar wajib memiliki eventId unik.",
    tone: "danger",
  },
  CONFLICTING_IDENTITY: {
    title: "Konflik payload pada eventId yang sama",
    guidance:
      "Dua event memakai eventId sama tetapi isi berbeda. Pisahkan identitasnya atau samakan data sumber.",
    tone: "danger",
  },
  CROSS_CONTEXT_EVENT: {
    title: "Konteks klub atau musim event tidak cocok",
    guidance:
      "Pastikan clubId dan seasonId pada setiap event sama dengan klub sesi aktif dan seasonId payload utama.",
    tone: "danger",
  },
  CROSS_TENANT: {
    title: "Akses lintas klub ditolak",
    guidance:
      "clubId / club_id pada permintaan tidak cocok dengan keanggotaan klub sesi Anda. Kosongkan clubId atau gunakan ID klub Anda sendiri.",
    tone: "danger",
  },
  INVALID_JSON: {
    title: "Format JSON tidak valid",
    guidance:
      "Periksa tanda koma berlebih, tanda kutip ganda, atau kurung kurawal yang belum ditutup pada teks JSON.",
    tone: "danger",
  },
  INVALID_ENVELOPE: {
    title: "Struktur payload tidak valid",
    guidance:
      "Kirim objek payload proyeksi W08 atau array event W07 yang valid dan tidak kosong.",
    tone: "danger",
  },
  INVALID_SCHEMA: {
    title: "Skema input W07/W08 tidak valid",
    guidance:
      "Periksa daftar isu di bawah untuk melihat field yang kurang, salah tipe, atau tidak dikenal.",
    tone: "danger",
  },
  REQUEST_TOO_LARGE: {
    title: "Ukuran payload melebihi batas 1 MB",
    guidance:
      "Kurangi jumlah event pada pratinjau agar ukuran JSON berada di bawah 1.048.576 byte.",
    tone: "warning",
  },
  UNAUTHENTICATED: {
    title: "Sesi masuk diperlukan",
    guidance:
      "Silakan masuk terlebih dahulu melalui halaman login JUARA agar server dapat memverifikasi keanggotaan klub Anda.",
    tone: "warning",
  },
  NO_CLUB: {
    title: "Akun belum terhubung ke klub",
    guidance:
      "Hubungkan akun Anda ke klub JUARA sebelum menjalankan pratinjau proyeksi.",
    tone: "warning",
  },
  FORBIDDEN: {
    title: "Peran Anda tidak memiliki izin akses",
    guidance: "Hubungi Owner atau administrator klub untuk memeriksa hak akses Anda.",
    tone: "warning",
  },
  UNSUPPORTED_ROLE: {
    title: "Peran keanggotaan tidak didukung",
    guidance: "Peran sesi Anda tidak dikenali oleh modul proyeksi W08.",
    tone: "warning",
  },
  NETWORK_ERROR: {
    title: "Gagal menghubungi layanan pratinjau",
    guidance: "Periksa koneksi jaringan atau coba jalankan pratinjau kembali.",
    tone: "warning",
  },
}

export function describeErrorCode(code: string): ErrorDescription {
  return (
    ERROR_CODE_MAP[code] ?? {
      title: `Validasi pratinjau gagal (${code})`,
      guidance: "Periksa pesan kesalahan dan daftar isu di bawah lalu coba lagi.",
      tone: "danger",
    }
  )
}

export function describeScrUnavailableReason(reason: string): {
  label: string
  explanation: string
} {
  switch (reason) {
    case "DENOMINATOR_MISSING":
      return {
        label: "Denominator SCR tidak tersedia",
        explanation:
          "Tidak ada event dalam horizon yang ditandai scrDenominator: true, sehingga rasio SCR tidak dapat dihitung tanpa asumsi diam-diam.",
      }
    case "DENOMINATOR_ZERO":
      return {
        label: "Denominator SCR bernilai nol (Rp 0)",
        explanation:
          "Total pendapatan/denominator SCR pada horizon bernilai tepat Rp 0 sehingga pembagian rasio tidak terdefinisi.",
      }
    case "DENOMINATOR_NEGATIVE":
      return {
        label: "Denominator SCR bernilai negatif",
        explanation:
          "Total denominator SCR pada horizon bernilai negatif sehingga zona SCR tidak valid untuk dihitung.",
      }
    default:
      return {
        label: `SCR tidak tersedia (${reason})`,
        explanation: "Data denominator SCR tidak memenuhi syarat perhitungan kebijakan v1.",
      }
  }
}

export function describeExclusionReason(reason: string): string {
  switch (reason) {
    case "BEFORE_HORIZON":
      return "Sebelum periode awal horizon"
    case "AFTER_AS_OF":
      return "Sesudah tanggal as-of"
    case "SCHEDULE_EXTENDS_AFTER_AS_OF":
      return "Jadwal amortisasi melewati tanggal as-of"
    default:
      return reason
  }
}

export function describeScrZone(
  scr: ScrResult
): {
  label: string
  tone: "success" | "warning" | "danger"
  summary: string
} {
  if (scr.status === "UNAVAILABLE") {
    return {
      label: "TIDAK TERSEDIA",
      tone: "warning",
      summary: describeScrUnavailableReason(scr.reason).label,
    }
  }
  if (scr.zone === "GREEN") {
    return {
      label: "ZONA HIJAU · AMAN",
      tone: "success",
      summary: `Di bawah atau sama dengan batas hijau (${formatBpsPercent(scr.thresholdsBps.greenMax)}).`,
    }
  }
  if (scr.zone === "YELLOW") {
    return {
      label: "ZONA KUNING · WASPADA",
      tone: "warning",
      summary: `Di antara batas hijau (${formatBpsPercent(scr.thresholdsBps.greenMax)}) dan kuning (${formatBpsPercent(scr.thresholdsBps.yellowMax)}).`,
    }
  }
  return {
    label: "ZONA MERAH · MELEBIHI BATAS",
    tone: "danger",
    summary: `Melampaui batas kuning (${formatBpsPercent(scr.thresholdsBps.yellowMax)}).`,
  }
}

export interface BuiltPayloadResult {
  ok: true
  payload: Record<string, unknown>
}

export interface BuiltPayloadError {
  ok: false
  code: string
  error: string
}

/**
 * Parses user-pasted JSON (either full W08 projection input object or raw W07 ContractEvent[])
 * and applies the form's startPeriod & asOfDate controls explicitly.
 */
export function buildPreviewRequestPayload(params: {
  rawJson: string
  startPeriod: string
  asOfDate: string
  openingCashRupiah: string
  clubId: string | null
}): BuiltPayloadResult | BuiltPayloadError {
  const trimmed = params.rawJson.trim()
  if (!trimmed) {
    return {
      ok: false,
      code: "INVALID_ENVELOPE",
      error: "Tempel JSON event W07 atau payload proyeksi terlebih dahulu.",
    }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return {
      ok: false,
      code: "INVALID_JSON",
      error: "Teks yang ditempel bukan JSON yang valid.",
    }
  }

  // Case 1: User pasted a raw array of W07 ContractEvents.
  if (Array.isArray(parsed)) {
    const events = parsed as Array<Record<string, unknown>>
    const firstEvent = events[0]
    const inferredClubId =
      params.clubId ??
      (typeof firstEvent?.clubId === "string" && firstEvent.clubId.trim()
        ? firstEvent.clubId.trim()
        : SAMPLE_CLUB_ID)
    const inferredSeasonId =
      typeof firstEvent?.seasonId === "string" && firstEvent.seasonId.trim()
        ? firstEvent.seasonId.trim()
        : "SEASON-2026-27"

    const cleanRupiah = params.openingCashRupiah.replace(/[.,\s]/g, "").trim() || "0"
    let openingMinor = "0"
    if (/^-?\d+$/.test(cleanRupiah)) {
      openingMinor = (BigInt(cleanRupiah) * BigInt(100)).toString()
    } else {
      return {
        ok: false,
        code: "INVALID_SCHEMA",
        error: "Kas awal harus berupa angka rupiah bulat.",
      }
    }

    const costTreatments: Record<string, unknown> = {}
    for (const ev of events) {
      if (ev && typeof ev === "object" && typeof ev.eventId === "string" && ev.eventId.trim()) {
        const isOut = ev.flowKind === "CASH_OUT" && ev.revenue !== true
        costTreatments[ev.eventId.trim()] = isOut
          ? { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" }
          : { kind: "NONE" }
      }
    }

    return {
      ok: true,
      payload: {
        policyVersion: W08_POLICY_VERSION_UI,
        modelVersion: W08_MODEL_VERSION_UI,
        clubId: inferredClubId,
        seasonId: inferredSeasonId,
        resolvedContext: { fiscalYearStartMonth: 7, resolvedSeasonId: inferredSeasonId },
        startPeriod: params.startPeriod.trim(),
        asOfDate: params.asOfDate.trim(),
        openingCash: { amountMinor: openingMinor, currency: "IDR", scale: 2 },
        events,
        modelPolicy: {
          modelVersion: W08_MODEL_VERSION_UI,
          costTreatments,
          scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 },
        },
      },
    }
  }

  // Case 2: User pasted a full W08 projection input object.
  if (parsed && typeof parsed === "object") {
    const obj = { ...(parsed as Record<string, unknown>) }
    if (params.startPeriod.trim()) {
      obj.startPeriod = params.startPeriod.trim()
    }
    if (params.asOfDate.trim()) {
      obj.asOfDate = params.asOfDate.trim()
    }
    return { ok: true, payload: obj }
  }

  return {
    ok: false,
    code: "INVALID_ENVELOPE",
    error: "JSON harus berupa objek payload W08 atau array event W07.",
  }
}

export type SamplePresetId = "healthy" | "unavailable" | "supersedes"

export interface SamplePreset {
  id: SamplePresetId
  label: string
  startPeriod: string
  horizonMonths: number
  asOfDate: string
  openingCashRupiah: string
  payload: Record<string, unknown>
}

export function createSamplePreset(id: SamplePresetId, clubId?: string | null): SamplePreset {
  const activeClub = clubId && clubId.trim().length > 0 ? clubId.trim() : SAMPLE_CLUB_ID

  if (id === "unavailable") {
    const payload = {
      policyVersion: W08_POLICY_VERSION_UI,
      modelVersion: W08_MODEL_VERSION_UI,
      clubId: activeClub,
      seasonId: "SEASON-2026-27",
      resolvedContext: { fiscalYearStartMonth: 7, resolvedSeasonId: "SEASON-2026-27" },
      startPeriod: "2026-07",
      asOfDate: "2026-08-31",
      openingCash: { amountMinor: "120000000000", currency: "IDR", scale: 2 },
      events: [
        {
          eventId: "EV-PAYROLL-JUL",
          sourceKind: "INPUT_MANUAL_KLUB",
          sourceLabel: "Gaji Skuad Juli",
          sourceRef: "PAY-2026-07",
          clubId: activeClub,
          seasonId: "SEASON-2026-27",
          effectiveDate: "2026-07-25",
          cashClass: "OPERATING",
          flowKind: "CASH_OUT",
          amount: { amountMinor: "32000000000", currency: "IDR", scale: 2 },
          revenue: false,
          scrNumerator: true,
          scrDenominator: false,
          assumptions: [],
        },
        {
          eventId: "EV-PAYROLL-AUG",
          sourceKind: "INPUT_MANUAL_KLUB",
          sourceLabel: "Gaji Skuad Agustus",
          sourceRef: "PAY-2026-08",
          clubId: activeClub,
          seasonId: "SEASON-2026-27",
          effectiveDate: "2026-08-25",
          cashClass: "OPERATING",
          flowKind: "CASH_OUT",
          amount: { amountMinor: "32000000000", currency: "IDR", scale: 2 },
          revenue: false,
          scrNumerator: true,
          scrDenominator: false,
          assumptions: [],
        },
      ],
      modelPolicy: {
        modelVersion: W08_MODEL_VERSION_UI,
        costTreatments: {
          "EV-PAYROLL-JUL": { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" },
          "EV-PAYROLL-AUG": { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" },
        },
        scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 },
      },
    }
    return {
      id,
      label: "Contoh SCR Unavailable",
      startPeriod: "2026-07",
      horizonMonths: 2,
      asOfDate: "2026-08-31",
      openingCashRupiah: "1200000000",
      payload,
    }
  }

  if (id === "supersedes") {
    const payload = {
      policyVersion: W08_POLICY_VERSION_UI,
      modelVersion: W08_MODEL_VERSION_UI,
      clubId: activeClub,
      seasonId: "SEASON-2026-27",
      resolvedContext: { fiscalYearStartMonth: 7, resolvedSeasonId: "SEASON-2026-27" },
      startPeriod: "2026-07",
      asOfDate: "2026-07-31",
      openingCash: { amountMinor: "150000000000", currency: "IDR", scale: 2 },
      events: [
        {
          eventId: "EV-REV-REVISED",
          sourceKind: "INPUT_MANUAL_KLUB",
          sourceLabel: "Revisi Kontrak Sponsor Utama",
          sourceRef: "SP-2026-REV2",
          clubId: activeClub,
          seasonId: "SEASON-2026-27",
          effectiveDate: "2026-07-10",
          cashClass: "OPERATING",
          flowKind: "CASH_IN",
          amount: { amountMinor: "85000000000", currency: "IDR", scale: 2 },
          revenue: true,
          scrNumerator: false,
          scrDenominator: true,
          assumptions: [],
          supersedes: "EV-REV-ORIGINAL",
        },
      ],
      modelPolicy: {
        modelVersion: W08_MODEL_VERSION_UI,
        costTreatments: {
          "EV-REV-REVISED": { kind: "NONE" },
        },
        scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 },
      },
    }
    return {
      id,
      label: "Contoh Error Supersedes",
      startPeriod: "2026-07",
      horizonMonths: 1,
      asOfDate: "2026-07-31",
      openingCashRupiah: "1500000000",
      payload,
    }
  }

  // Default: "healthy" — 3-month projection with revenue, payroll, capitalized transfer, and 1 post-horizon excluded event
  const payload = {
    policyVersion: W08_POLICY_VERSION_UI,
    modelVersion: W08_MODEL_VERSION_UI,
    clubId: activeClub,
    seasonId: "SEASON-2026-27",
    resolvedContext: { fiscalYearStartMonth: 7, resolvedSeasonId: "SEASON-2026-27" },
    startPeriod: "2026-07",
    asOfDate: "2026-09-30",
    openingCash: { amountMinor: "250000000000", currency: "IDR", scale: 2 },
    events: [
      {
        eventId: "EV-SPONSOR-JUL",
        sourceKind: "INPUT_MANUAL_KLUB",
        sourceLabel: "Sponsor Utama Termin 1",
        sourceRef: "SP-2026-01",
        clubId: activeClub,
        seasonId: "SEASON-2026-27",
        effectiveDate: "2026-07-05",
        cashClass: "OPERATING",
        flowKind: "CASH_IN",
        amount: { amountMinor: "120000000000", currency: "IDR", scale: 2 },
        revenue: true,
        scrNumerator: false,
        scrDenominator: true,
        assumptions: [],
      },
      {
        eventId: "EV-PAYROLL-JUL",
        sourceKind: "INPUT_MANUAL_KLUB",
        sourceLabel: "Gaji Skuad Juli",
        sourceRef: "PAY-2026-07",
        clubId: activeClub,
        seasonId: "SEASON-2026-27",
        effectiveDate: "2026-07-25",
        cashClass: "OPERATING",
        flowKind: "CASH_OUT",
        amount: { amountMinor: "42000000000", currency: "IDR", scale: 2 },
        revenue: false,
        scrNumerator: true,
        scrDenominator: false,
        assumptions: [],
      },
      {
        eventId: "EV-TRANSFER-JUL",
        sourceKind: "INPUT_MANUAL_KLUB",
        sourceLabel: "Biaya Transfer Pemain Inti",
        sourceRef: "TRF-2026-04",
        clubId: activeClub,
        seasonId: "SEASON-2026-27",
        effectiveDate: "2026-07-12",
        cashClass: "INVESTING",
        flowKind: "CASH_OUT",
        amount: { amountMinor: "60000000000", currency: "IDR", scale: 2 },
        revenue: false,
        scrNumerator: true,
        scrDenominator: false,
        assumptions: [],
      },
      {
        eventId: "EV-TICKET-AUG",
        sourceKind: "INPUT_MANUAL_KLUB",
        sourceLabel: "Tiket & Matchday Agustus",
        sourceRef: "MD-2026-08",
        clubId: activeClub,
        seasonId: "SEASON-2026-27",
        effectiveDate: "2026-08-18",
        cashClass: "OPERATING",
        flowKind: "CASH_IN",
        amount: { amountMinor: "75000000000", currency: "IDR", scale: 2 },
        revenue: true,
        scrNumerator: false,
        scrDenominator: true,
        assumptions: [],
      },
      {
        eventId: "EV-PAYROLL-AUG",
        sourceKind: "INPUT_MANUAL_KLUB",
        sourceLabel: "Gaji Skuad Agustus",
        sourceRef: "PAY-2026-08",
        clubId: activeClub,
        seasonId: "SEASON-2026-27",
        effectiveDate: "2026-08-25",
        cashClass: "OPERATING",
        flowKind: "CASH_OUT",
        amount: { amountMinor: "42000000000", currency: "IDR", scale: 2 },
        revenue: false,
        scrNumerator: true,
        scrDenominator: false,
        assumptions: [],
      },
      {
        eventId: "EV-BROADCAST-SEP",
        sourceKind: "INPUT_MANUAL_KLUB",
        sourceLabel: "Hak Siar Termin 1",
        sourceRef: "BC-2026-09",
        clubId: activeClub,
        seasonId: "SEASON-2026-27",
        effectiveDate: "2026-09-10",
        cashClass: "OPERATING",
        flowKind: "CASH_IN",
        amount: { amountMinor: "95000000000", currency: "IDR", scale: 2 },
        revenue: true,
        scrNumerator: false,
        scrDenominator: true,
        assumptions: [],
      },
      {
        eventId: "EV-PAYROLL-SEP",
        sourceKind: "INPUT_MANUAL_KLUB",
        sourceLabel: "Gaji Skuad September",
        sourceRef: "PAY-2026-09",
        clubId: activeClub,
        seasonId: "SEASON-2026-27",
        effectiveDate: "2026-09-25",
        cashClass: "OPERATING",
        flowKind: "CASH_OUT",
        amount: { amountMinor: "42000000000", currency: "IDR", scale: 2 },
        revenue: false,
        scrNumerator: true,
        scrDenominator: false,
        assumptions: [],
      },
      {
        eventId: "EV-FUTURE-OCT",
        sourceKind: "INPUT_MANUAL_KLUB",
        sourceLabel: "Biaya Operasional Oktober (Di Luar As-Of)",
        sourceRef: "OPS-2026-10",
        clubId: activeClub,
        seasonId: "SEASON-2026-27",
        effectiveDate: "2026-10-15",
        cashClass: "OPERATING",
        flowKind: "CASH_OUT",
        amount: { amountMinor: "18000000000", currency: "IDR", scale: 2 },
        revenue: false,
        scrNumerator: false,
        scrDenominator: false,
        assumptions: [],
      },
    ],
    modelPolicy: {
      modelVersion: W08_MODEL_VERSION_UI,
      costTreatments: {
        "EV-SPONSOR-JUL": { kind: "NONE" },
        "EV-PAYROLL-JUL": { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" },
        "EV-TRANSFER-JUL": {
          kind: "CAPITALIZE",
          schedule: {
            startPeriod: "2026-07",
            durationMonths: 6,
            rounding: "EXACT_MINOR_RESIDUAL_LAST",
          },
        },
        "EV-TICKET-AUG": { kind: "NONE" },
        "EV-PAYROLL-AUG": { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" },
        "EV-BROADCAST-SEP": { kind: "NONE" },
        "EV-PAYROLL-SEP": { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" },
        "EV-FUTURE-OCT": { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" },
      },
      scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 },
    },
  }

  return {
    id,
    label: "Contoh Lengkap (SCR Hijau)",
    startPeriod: "2026-07",
    horizonMonths: 3,
    asOfDate: "2026-09-30",
    openingCashRupiah: "2500000000",
    payload,
  }
}
