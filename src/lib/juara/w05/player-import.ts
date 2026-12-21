import { createHash } from "node:crypto"
import { can } from "../capabilities.ts"
import type { JuaraRole } from "../rbac.ts"
import { parseCsv } from "./csv.ts"

export const W05_SCHEMA_VERSION = "w05-player-csv-v2"
export const W05_MAX_FILE_BYTES = 256 * 1024
export const W05_MAX_ROWS = 2000
export const W05_MAX_COLUMNS = 14
export const W05_MAX_DIAGNOSTICS = 100
export const W05_MAX_EXISTING_KEYS = 10000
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
  sourceGroup?: string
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
  season: { season_label: string; source_label: string; imported_at: null; source: "SYNTHETIC_UNVERIFIED"; verified: false }
  context: {
    season: { source: "SYNTHETIC_UNVERIFIED"; verified: false; note: string }
    existingKeys: { source: "CLIENT_SUPPLIED_UNVERIFIED"; count: number; verified: false; note: string }
  }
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

function quarterOf(dob: string) {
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
    return { source_row: sourceRow, status: "REJECTED", code: "INVALID_DATE_OF_BIRTH", message: "Tanggal lahir harus ISO YYYY-MM-DD yang valid." }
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
    // Strict base-10 integer: no hex, exponent, leading plus or leading zero coercion.
    if (!/^(0|[1-9]\d*)$/.test(valueText)) {
      return { source_row: sourceRow, status: "REJECTED", code: "INVALID_MARKET_VALUE", message: "Nilai pasar harus bilangan bulat desimal non-negatif." }
    }
    marketValue = Number(valueText)
    if (!Number.isSafeInteger(marketValue)) {
      return { source_row: sourceRow, status: "REJECTED", code: "INVALID_MARKET_VALUE", message: "Nilai pasar terlalu besar." }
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
    identityGroup: `${normalizeName(fullName)}|${dob}`,
    sourceGroup: sourceId ? `ID:${sourceId}` : undefined,
    data: {
      full_name: fullName, date_of_birth: dob,
      source_player_id: sourceId || null,
      phv_maturity_stage: maturity, nationality: nationality || null,
      is_foreign_quota: foreign, primary_role: primary || null, secondary_role: secondary || null,
      current_ability_grade: ability || null, potential_ceiling_grade: potential || null,
      academy_readiness_index: ari, is_homegrown_epa: homegrown, estimated_market_value: marketValue,
    },
    provenance: { club_id: clubId, source_label: sourceLabel, source_row: sourceRow, imported_at: null },
    derived: { birth_quarter: quarterOf(dob), csv_birth_quarter_ignored: Boolean(values.birth_quarter && values.birth_quarter.trim() !== quarterOf(dob)) },
  }
}

/** One result builder so summary, visible rows and diagnostics can never disagree. */
function buildResult(base: Omit<PreviewResult, "counts" | "rows" | "diagnostics" | "diagnosticsTruncated">, rows: PreviewRow[]): PreviewResult {
  const diagnostics = rows.filter((r) => r.status !== "ACCEPTED")
  return {
    ...base,
    counts: {
      accepted: rows.filter((r) => r.status === "ACCEPTED").length,
      rejected: rows.filter((r) => r.status === "REJECTED").length,
      quarantined: rows.filter((r) => r.status === "QUARANTINED").length,
      duplicateInFile: rows.filter((r) => r.code === "DUPLICATE_IN_FILE").length,
    },
    rows,
    diagnostics: diagnostics.slice(0, W05_MAX_DIAGNOSTICS),
    diagnosticsTruncated: Math.max(0, diagnostics.length - W05_MAX_DIAGNOSTICS),
  }
}

/** PREVIEW_ONLY: parse, validate and quarantine conflicts. Never writes to any table. */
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
      season_label: options.seasonLabel, source_label: options.sourceLabel, imported_at: null,
      source: "SYNTHETIC_UNVERIFIED" as const, verified: false as const,
    },
    context: {
      season: { source: "SYNTHETIC_UNVERIFIED" as const, verified: false as const,
        note: "Label musim dari input sintetis; bukan musim terverifikasi dari klub." },
      existingKeys: { source: "CLIENT_SUPPLIED_UNVERIFIED" as const, verified: false as const,
        count: (options.existingNaturalKeys ?? []).length,
        note: "Kunci pemain existing berasal dari pemanggil; bukan rekonsiliasi roster klub yang otoritatif." },
    },
  }
  const fail = (code: string, message: string, sourceRow = 1) => buildResult(base, [
    { source_row: sourceRow, status: "REJECTED", code, message },
  ])

  if (Buffer.byteLength(options.csvText, "utf8") > W05_MAX_FILE_BYTES) {
    return fail("FILE_TOO_LARGE", `Berkas melebihi ${W05_MAX_FILE_BYTES} byte.`)
  }
  if ((options.existingNaturalKeys ?? []).length > W05_MAX_EXISTING_KEYS) {
    return fail("TOO_MANY_EXISTING_KEYS", `Kunci existing melebihi ${W05_MAX_EXISTING_KEYS}.`)
  }
  if (!/^\d{4}\/\d{4}$/.test(options.seasonLabel)) return fail("INVALID_SEASON_LABEL", "Label musim harus YYYY/YYYY.")
  if (!["TEMPLATE_PRD", "INPUT_MANUAL_KLUB"].includes(options.sourceLabel)) return fail("INVALID_SOURCE_LABEL", "Sumber tidak dikenal.")

  const parsed = parseCsv(options.csvText)
  // All logical data records, including structurally invalid ones, count toward the row cap.
  const logicalRecords = parsed.rows.length + parsed.errors.length
  if (logicalRecords > W05_MAX_ROWS) return fail("TOO_MANY_ROWS", `Jumlah baris melebihi ${W05_MAX_ROWS}.`)
  if (parsed.errors.length > 0) {
    // Preserve the parser's original error category (EMPTY_FILE / UNTERMINATED_QUOTE / etc.).
    return buildResult(base, parsed.errors.map((e) => ({
      source_row: e.source_row, status: "REJECTED" as const, code: e.code, message: e.message,
    })))
  }
  if (parsed.header.length > W05_MAX_COLUMNS) return fail("TOO_MANY_COLUMNS", `Jumlah kolom melebihi ${W05_MAX_COLUMNS}.`)
  const forbidden = parsed.header.filter((h) => FORBIDDEN.test(h))
  if (forbidden.length > 0) return fail("FORBIDDEN_COLUMN", `Kolom finansial/rahasia dilarang: ${forbidden.join(", ")}`)
  const unknown = parsed.header.filter((h) => !ALLOWED_COLUMNS.has(h))
  if (unknown.length > 0) return fail("UNKNOWN_COLUMN", `Kolom tidak dikenal: ${unknown.join(", ")}`)
  const missing = REQUIRED_COLUMNS.filter((c) => !parsed.header.includes(c))
  if (missing.length > 0) return fail("MISSING_REQUIRED_COLUMN", `Kolom wajib hilang: ${missing.join(", ")}`)

  const existing = new Set(options.existingNaturalKeys ?? [])
  const rows: PreviewRow[] = parsed.rows.map((r) =>
    validateRow(r.values, r.source_row, options.clubId, options.sourceLabel))

  // Resolve IDENTITIES as immutable connected components BEFORE assigning any outcome.
  // No row is mutated while components are formed; this keeps chains/cycles order-independent.
  const parent = rows.map((_, i) => i)
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] } return x }
  const union = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra }
  const byName = new Map<string, number>()
  const bySource = new Map<string, number>()
  rows.forEach((r, i) => {
    if (r.status !== "ACCEPTED") return
    if (r.identityGroup) {
      const seen = byName.get(r.identityGroup)
      if (seen === undefined) byName.set(r.identityGroup, i); else union(seen, i)
    }
    if (r.sourceGroup) {
      const seen = bySource.get(r.sourceGroup)
      if (seen === undefined) bySource.set(r.sourceGroup, i); else union(seen, i)
    }
  })
  const components = new Map<number, number[]>()
  rows.forEach((_, i) => {
    const root = find(i)
    const list = components.get(root) ?? []
    list.push(i); components.set(root, list)
  })
  const quarantined = new Set<PreviewRow>()
  for (const indices of components.values()) {
    if (indices.length < 2) continue
    const group = indices.map((i) => rows[i])
    const ids = new Set(group.map((r) => String(r.data?.source_player_id ?? "").trim()))
    const fingerprints = new Set(group.map((r) => JSON.stringify(r.data)))
    const noId = ids.size === 1 && ids.has("")
    const identical = !noId && ids.size === 1 && fingerprints.size === 1
    if (identical) {
      group.slice(1).forEach((r) => {
        r.status = "QUARANTINED"; r.code = "DUPLICATE_IN_FILE"
        r.message = "Baris identik dengan baris pertama pada komponen yang sama."
        r.data = undefined; quarantined.add(r)
      })
      continue
    }
    const code = noId ? "AMBIGUOUS_NAME_DOB" : "SOURCE_ID_CONFLICT"
    for (const r of group) {
      r.status = "QUARANTINED"; r.code = code
      r.message = "Komponen identitas terhubung mengandung konflik/ambiguitas; seluruh komponen dikarantina tanpa urutan."
      r.data = undefined; quarantined.add(r)
    }
  }
  for (const r of rows) {
    if (r.status !== "ACCEPTED" || !r.naturalKey || quarantined.has(r)) continue
    if (existing.has(r.naturalKey)) {
      r.status = "QUARANTINED"; r.code = "DUPLICATE_EXISTING"
      r.message = "Kunci natural cocok dengan kunci existing yang diberikan pemanggil (belum diverifikasi klub)."
      r.data = undefined
    }
  }
  rows.sort((a, b) => a.source_row - b.source_row)
  return buildResult(base, rows)
}
