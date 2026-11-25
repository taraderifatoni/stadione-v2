import { createHash } from "node:crypto"
import { can } from "../capabilities.ts"
import type { JuaraRole } from "../rbac.ts"
import { parseCsv } from "./csv.ts"

export const W05_SCHEMA_VERSION = "w05-player-csv-v2"
export const W05_MAX_FILE_BYTES = 256 * 1024
export const W05_MAX_ROWS = 2000
export const W05_MAX_COLUMNS = 14
export const W05_MAX_DIAGNOSTICS = 100
export const W05_CAPABILITIES = { preview: "squad.read", commit: "squad.edit" } as const
export const canPreview = (role: JuaraRole) => can("squad.read", role)
export const canCommit = (role: JuaraRole) => can("squad.edit", role)

const REQUIRED_COLUMNS = ["full_name", "date_of_birth"]
const ALLOWED_COLUMNS = new Set([
  "full_name", "date_of_birth", "source_player_id", "birth_quarter", "phv_maturity_stage", "nationality",
  "is_foreign_quota", "primary_role", "secondary_role", "current_ability_grade",
  "potential_ceiling_grade", "academy_readiness_index", "is_homegrown_epa", "estimated_market_value",
])
const FORBIDDEN = /salary|enc|fee|sponsor|parent|guardian|amortization|net_book|contract|raw_value/i
const MATURITY = new Set(["PRE_PHV", "CIRCA_PHV", "POST_PHV", "ADULT"])
const ABILITY = new Set(["A+", "A", "B+", "B", "C"])
const POTENTIAL = new Set(["A+", "A", "B"])
const QUARTERS = ["Q1", "Q2", "Q3", "Q4"]

export interface PreviewOptions {
  csvText: string
  clubId: string
  seasonLabel: string
  sourceLabel: "TEMPLATE_PRD" | "INPUT_MANUAL_KLUB"
  existingNaturalKeys?: string[]
}

export interface PreviewRow {
  source_row: number
  status: "ACCEPTED" | "REJECTED" | "QUARANTINED"
  code?: string
  message?: string
  naturalKey?: string
  identityGroup?: string
  ambiguousCode?: string
  data?: Record<string, unknown>
  provenance?: { club_id: string; source_label: string; source_row: number; imported_at: null }
  derived?: Record<string, unknown>
}

export interface PreviewResult {
  label: "PREVIEW_ONLY"
  note: string
  writes: 0
  importId: string
  schemaVersion: string
  clubId: string
  season: { season_label: string; club_id: string; source_label: string; imported_at: null }
  counts: { accepted: number; rejected: number; quarantined: number; duplicateInFile: number }
  rows: PreviewRow[]
  diagnostics: PreviewRow[]
  diagnosticsTruncated: number
}

function normalizeName(value: string) {
  return value.trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ")
}

function naturalKey(clubId: string, fullName: string, dob: string, sourceId: string) {
  const identity = sourceId ? `ID:${sourceId.trim()}` : `NAME_DOB:${normalizeName(fullName)}|${dob}`
  return createHash("sha256").update(`${clubId}|${identity}`).digest("hex")
}

function quarterOf(dob: string): string {
  const month = Number(dob.slice(5, 7))
  return QUARTERS[Math.floor((month - 1) / 3)]
}

function validIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const t = Date.parse(`${value}T00:00:00Z`)
  if (Number.isNaN(t)) return false
  return new Date(t).toISOString().slice(0, 10) === value
}

function strictBool(value: string | undefined, fallback = false): boolean | null {
  if (value === undefined || value.trim() === "") return fallback
  if (value.trim() === "true") return true
  if (value.trim() === "false") return false
  return null
}

function validateRow(values: Record<string, string>, sourceRow: number, clubId: string, sourceLabel: string): PreviewRow {
  const fullName = (values.full_name ?? "").trim()
  const dob = (values.date_of_birth ?? "").trim()
  if (!fullName || fullName.length > 150) {
    return { source_row: sourceRow, status: "REJECTED", code: "INVALID_FULL_NAME", message: "Nama pemain wajib 1–150 karakter." }
  }
  if (!validIsoDate(dob)) {
    return { source_row: sourceRow, status: "REJECTED", code: "INVALID_DATE_OF_BIRTH", message: "Tanggal lahar harus ISO YYYY-MM-DD yang valid." }
  }
  const maturity = (values.phv_maturity_stage || "ADULT").trim()
  if (!MATURITY.has(maturity)) {
    return { source_row: sourceRow, status: "REJECTED", code: "INVALID_MATURITY_STAGE", message: "Tahap kematangan tidak dikenal." }
  }
  const foreign = strictBool(values.is_foreign_quota)
  const homegrown = strictBool(values.is_homegrown_epa)
  if (foreign === null || homegrown === null) {
    return { source_row: sourceRow, status: "REJECTED", code: "INVALID_BOOLEAN", message: "Kolom boolean hanya true/false." }
  }
  const primary = (values.primary_role ?? "").trim()
  const secondary = (values.secondary_role ?? "").trim()
  if (primary && secondary && primary.toLocaleLowerCase() === secondary.toLocaleLowerCase()) {
    return { source_row: sourceRow, status: "REJECTED", code: "ROLE_DUPLICATE", message: "Peran utama dan sekunder tidak boleh sama." }
  }
  const ability = (values.current_ability_grade ?? "").trim()
  if (ability && !ABILITY.has(ability)) {
    return { source_row: sourceRow, status: "REJECTED", code: "INVALID_ABILITY_GRADE", message: "Grade kemampuan tidak dikenal." }
  }
  const potential = (values.potential_ceiling_grade ?? "").trim()
  if (potential && !POTENTIAL.has(potential)) {
    return { source_row: sourceRow, status: "REJECTED", code: "INVALID_POTENTIAL_GRADE", message: "Grade potensi tidak dikenal." }
  }
  const ariText = (values.academy_readiness_index ?? "").trim()
  let ari: number | null = null
  if (ariText) {
    ari = Number(ariText)
    if (!Number.isFinite(ari) || ari < 0 || ari > 100 || !/^\d+(\.\d{1,2})?$/.test(ariText)) {
      return { source_row: sourceRow, status: "REJECTED", code: "INVALID_ARI", message: "ARI harus 0–100 (maksimal 2 desimal)." }
    }
  }
  const valueText = (values.estimated_market_value ?? "").trim()
  let marketValue: number | null = null
  if (valueText) {
    marketValue = Number(valueText)
    if (!Number.isSafeInteger(marketValue) || marketValue < 0) {
      return { source_row: sourceRow, status: "REJECTED", code: "INVALID_MARKET_VALUE", message: "Nilai pasar harus bilangan bulat non-negatif." }
    }
  }
  const nationality = (values.nationality ?? "").trim()
  if (nationality.length > 50) {
    return { source_row: sourceRow, status: "REJECTED", code: "NATIONALITY_TOO_LONG", message: "Kebangsaan maksimal 50 karakter." }
  }
  const sourceId = (values.source_player_id ?? "").trim()
  return {
    source_row: sourceRow,
    status: "ACCEPTED",
    naturalKey: naturalKey(clubId, fullName, dob, sourceId),
    data: {
      full_name: fullName, date_of_birth: dob,
      source_player_id: sourceId || null,
      phv_maturity_stage: maturity, nationality: nationality || null,
      is_foreign_quota: foreign, primary_role: primary || null, secondary_role: secondary || null,
      current_ability_grade: ability || null, potential_ceiling_grade: potential || null,
      academy_readiness_index: ari, is_homegrown_epa: homegrown, estimated_market_value: marketValue,
    },
    provenance: { club_id: clubId, source_label: sourceLabel, source_row: sourceRow, imported_at: null },
    // birth_quarter is derived server-side; a mismatching CSV value is never trusted.
    derived: { birth_quarter: quarterOf(dob), csv_birth_quarter_ignored: Boolean(values.birth_quarter && values.birth_quarter.trim() !== quarterOf(dob)) },
  }
}

/** PREVIEW_ONLY: parse, validate, dedup and provenance. Never writes to any table. */
export function previewImport(options: PreviewOptions): PreviewResult {
  const normalized = options.csvText.trim().replace(/\r\n/g, "\n")
  const keys = [...(options.existingNaturalKeys ?? [])].sort().join(",")
  const importId = createHash("sha256")
    .update(`${W05_SCHEMA_VERSION}|${options.clubId}|${options.seasonLabel}|${options.sourceLabel}|${keys}|${normalized}`)
    .digest("hex")
  const base = {
    label: "PREVIEW_ONLY" as const,
    note: "PREVIEW_ONLY — tidak ada baris yang ditulis; ini bukan bukti COMMIT_EXECUTED.",
    writes: 0 as const,
    importId, schemaVersion: W05_SCHEMA_VERSION, clubId: options.clubId,
    season: {
      season_label: options.seasonLabel, club_id: options.clubId,
      source_label: options.sourceLabel, imported_at: null,
    },
  }
  if (Buffer.byteLength(options.csvText, "utf8") > W05_MAX_FILE_BYTES) {
    return { ...base, counts: { accepted: 0, rejected: 0, quarantined: 0, duplicateInFile: 0 }, diagnostics: [], diagnosticsTruncated: 0, rows: [
      { source_row: 1, status: "REJECTED", code: "FILE_TOO_LARGE", message: `Berkas melebihi ${W05_MAX_FILE_BYTES} byte.` },
    ] }
  }
  if (!/^\d{4}\/\d{4}$/.test(options.seasonLabel)) {
    return { ...base, counts: { accepted: 0, rejected: 0, quarantined: 0, duplicateInFile: 0 }, diagnostics: [], diagnosticsTruncated: 0, rows: [
      { source_row: 1, status: "REJECTED", code: "INVALID_SEASON_LABEL", message: "Label musim harus YYYY/YYYY." },
    ] }
  }
  if (!["TEMPLATE_PRD", "INPUT_MANUAL_KLUB"].includes(options.sourceLabel)) {
    return { ...base, counts: { accepted: 0, rejected: 0, quarantined: 0, duplicateInFile: 0 }, diagnostics: [], diagnosticsTruncated: 0, rows: [
      { source_row: 1, status: "REJECTED", code: "INVALID_SOURCE_LABEL", message: "Sumber tidak dikenal." },
    ] }
  }
  const parsed = parseCsv(options.csvText)
  if (parsed.header.length > W05_MAX_COLUMNS) {
    return { ...base, counts: { accepted: 0, rejected: 0, quarantined: 0, duplicateInFile: 0 }, diagnostics: [], diagnosticsTruncated: 0, rows: [
      { source_row: 1, status: "REJECTED", code: "TOO_MANY_COLUMNS", message: `Jumlah kolom melebihi ${W05_MAX_COLUMNS}.` },
    ] }
  }
  if (parsed.rows.length > W05_MAX_ROWS) {
    return { ...base, counts: { accepted: 0, rejected: 0, quarantined: 0, duplicateInFile: 0 }, diagnostics: [], diagnosticsTruncated: 0, rows: [
      { source_row: 1, status: "REJECTED", code: "TOO_MANY_ROWS", message: `Jumlah baris melebihi ${W05_MAX_ROWS}.` },
    ] }
  }
  const forbidden = parsed.header.filter((h) => FORBIDDEN.test(h))
  if (forbidden.length > 0) {
    return { ...base, counts: { accepted: 0, rejected: 0, quarantined: 0, duplicateInFile: 0 }, diagnostics: [], diagnosticsTruncated: 0, rows: [
      { source_row: 1, status: "REJECTED", code: "FORBIDDEN_COLUMN", message: `Kolom finansial/rahasia dilarang: ${forbidden.join(", ")}` },
    ] }
  }
  const unknown = parsed.header.filter((h) => !ALLOWED_COLUMNS.has(h))
  if (unknown.length > 0) {
    return { ...base, counts: { accepted: 0, rejected: 0, quarantined: 0, duplicateInFile: 0 }, diagnostics: [], diagnosticsTruncated: 0, rows: [
      { source_row: 1, status: "REJECTED", code: "UNKNOWN_COLUMN", message: `Kolom tidak dikenal: ${unknown.join(", ")}` },
    ] }
  }
  const missing = REQUIRED_COLUMNS.filter((c) => !parsed.header.includes(c))
  if (missing.length > 0) {
    return { ...base, counts: { accepted: 0, rejected: 0, quarantined: 0, duplicateInFile: 0 }, diagnostics: [], diagnosticsTruncated: 0, rows: [
      { source_row: 1, status: "REJECTED", code: "MISSING_REQUIRED_COLUMN", message: `Kolom wajib hilang: ${missing.join(", ")}` },
    ] }
  }
  const existing = new Set(options.existingNaturalKeys ?? [])
  const seen = new Set<string>()
  const rows: PreviewRow[] = parsed.errors.map((e) => ({
    source_row: e.source_row, status: "REJECTED" as const, code: e.code, message: e.message,
  }))
  let duplicateInFile = 0
  for (const parsedRow of parsed.rows) {
    const row = validateRow(parsedRow.values, parsedRow.source_row, options.clubId, options.sourceLabel)
    if (row.status !== "ACCEPTED" || !row.naturalKey) { rows.push(row); continue }
    const sourceId = String(row.data?.source_player_id ?? "")
    row.identityGroup = `${normalizeName(String(row.data?.full_name ?? ""))}|${String(row.data?.date_of_birth ?? "")}`
    if (seen.has(row.naturalKey)) {
      duplicateInFile++
      rows.push({ ...row, status: "QUARANTINED", code: "DUPLICATE_IN_FILE", message: "Kunci natural duplikat dalam berkas.", data: undefined })
      continue
    }
    seen.add(row.naturalKey)
    if (existing.has(row.naturalKey)) {
      rows.push({ ...row, status: "QUARANTINED", code: "DUPLICATE_EXISTING", message: "Kunci natural sudah ada untuk klub ini.", data: undefined })
      continue
    }
    rows.push(row)
  }
  // Ambiguous identity: same name+DOB but different source ids must be resolved, never merged.
  const byGroup = new Map<string, PreviewRow[]>()
  for (const r of rows) {
    if (r.status !== "ACCEPTED" || !r.identityGroup) continue
    const group = byGroup.get(r.identityGroup) ?? []
    group.push(r); byGroup.set(r.identityGroup, group)
  }
  const ambiguous = new Set<PreviewRow>()
  for (const group of byGroup.values()) {
    if (group.length <= 1) continue
    const ids = new Set(group.map((r) => String(r.data?.source_player_id ?? "").trim()))
    const code = ids.size > 1 ? "SOURCE_ID_CONFLICT" : ids.has("") ? "AMBIGUOUS_NAME_DOB" : null
    if (!code) continue
    for (const r of group) { r.ambiguousCode = code; ambiguous.add(r) }
  }
  for (const r of ambiguous) {
    r.status = "QUARANTINED"
    r.code = r.ambiguousCode ?? "AMBIGUOUS_NAME_DOB"
    r.message = "Identitas nama+tanggal lahir ambigu; perlu resolusi eksplisit, tidak digabung otomatis."
    r.data = undefined
  }
  rows.sort((a, b) => a.source_row - b.source_row)
  return {
    ...base,
    counts: {
      accepted: rows.filter((r) => r.status === "ACCEPTED").length,
      rejected: rows.filter((r) => r.status === "REJECTED").length,
      quarantined: rows.filter((r) => r.status === "QUARANTINED").length,
      duplicateInFile,
    },
    rows,
    diagnostics: rows.filter((r) => r.status !== "ACCEPTED").slice(0, W05_MAX_DIAGNOSTICS),
    diagnosticsTruncated: Math.max(0, rows.filter((r) => r.status !== "ACCEPTED").length - W05_MAX_DIAGNOSTICS),
  }
}
