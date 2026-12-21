/** Production-used envelope validation and load controller for the read-only squad page. */
import { createRevisionGuard } from "../w05/request-revision.ts"

const DEPTHS = ["STARTER", "BACKUP", "U21_SHADOW"]

export interface SquadEnvelope {
  label: string
  headcount: number
  coverageSlots: number
  roleGroups: Array<{ role: string; depth: string; playerId: string | null; playerName: string | null }>
  gaps: Array<{ role: string; depth: string }>
  ungrouped: number
  ageMatrix: Array<{ bracket: string; percent: number; slots: number }>
  gradeQuota: Record<string, [number, number]>
  rows: Array<{
    id: string; full_name: string; date_of_birth: string; primary_role: string | null
    secondary_role: string | null; current_ability_grade: string | null
    academy_readiness_index: number | null; source_label: string | null; source_row: number | null
    imported_at: string | null; role: string; depth: string | null; fit: string
  }>
  filters: { role: string; depth: string; source: string }
  season: { source: string; verified: boolean; clubId: string; note?: string }
  targetSource?: string
  sourceNote: string
  truncated?: boolean
  ageAssumption?: { asOf: string; rule: string; note: string } | string
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === "string"
const isNullableStr = (v: unknown): v is string | null => v === null || isStr(v)
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)
const isNullableNum = (v: unknown): v is number | null => v === null || isNum(v)
const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && v >= 0
const tuple = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1])

/** Validate EVERY field the page dereferences. Invalid input never reaches render. */
export function isSquadEnvelope(v: unknown): v is SquadEnvelope {
  if (!isObj(v)) return false
  if (v.label !== "READ_ONLY") return false
  if (!isInt(v.headcount) || !isInt(v.coverageSlots) || !isInt(v.ungrouped)) return false
  if (!Array.isArray(v.roleGroups) || !v.roleGroups.every((g) =>
    isObj(g) && isStr(g.role) && isStr(g.depth) && DEPTHS.includes(g.depth)
      && isNullableStr(g.playerId) && isNullableStr(g.playerName))) return false
  if (!Array.isArray(v.gaps) || !v.gaps.every((g) => isObj(g) && isStr(g.role) && isStr(g.depth))) return false
  if (!Array.isArray(v.ageMatrix) || !v.ageMatrix.every((b) =>
    isObj(b) && isStr(b.bracket) && isNum(b.percent) && isInt(b.slots))) return false
  const grade = v.gradeQuota
  if (!isObj(grade) || !["A", "B", "C"].every((k) => tuple(grade[k]))) return false
  if (!Array.isArray(v.rows) || !v.rows.every((r) => isObj(r)
    && isStr(r.id) && isStr(r.full_name) && isStr(r.date_of_birth)
    && isNullableStr(r.primary_role) && isNullableStr(r.secondary_role)
    && isNullableStr(r.current_ability_grade) && isNullableNum(r.academy_readiness_index)
    && isNullableStr(r.source_label) && isNullableNum(r.source_row) && isNullableStr(r.imported_at)
    && isStr(r.role) && isNullableStr(r.depth) && isStr(r.fit))) return false
  if (!isObj(v.filters) || !isStr(v.filters.role) || !isStr(v.filters.depth) || !isStr(v.filters.source)) return false
  if (!isObj(v.season) || !isStr(v.season.source) || typeof v.season.verified !== "boolean"
    || !isStr(v.season.clubId) || (v.season.note !== undefined && !isStr(v.season.note))) return false
  if (v.targetSource !== undefined && !isStr(v.targetSource)) return false
  if (!isStr(v.sourceNote)) return false
  if (v.truncated !== undefined && typeof v.truncated !== "boolean") return false
  if (v.ageAssumption !== undefined && !isStr(v.ageAssumption)
    && !(isObj(v.ageAssumption) && isStr(v.ageAssumption.asOf)
      && isStr(v.ageAssumption.rule) && isStr(v.ageAssumption.note))) return false
  return true
}

export interface SquadState {
  view: SquadEnvelope | null
  error: string | null
  loading: boolean
  role: string
  depth: string
  source: string
  selected: string
}

export interface SquadControllerDeps {
  guard: ReturnType<typeof createRevisionGuard>
  apply: (patch: Partial<SquadState>) => void
  fetchImpl?: typeof fetch
}

/** Actual load/controller path; same guard semantics as the preview flow. */
export function createSquadController(deps: SquadControllerDeps) {
  return {
    async load(search: string) {
      const token = deps.guard.next()
      const params = new URLSearchParams(search)
      const role = params.get("role") ?? "ALL"
      const depth = params.get("depth") ?? "ALL"
      const source = params.get("source") ?? "ALL"
      const selected = params.get("player") ?? ""
      deps.apply({ loading: true, error: null, view: null, role, depth, source, selected })
      try {
        const f = deps.fetchImpl ?? globalThis.fetch.bind(globalThis)
        const res = await f(
          `/api/juara/v1/clubs/squad?role=${encodeURIComponent(role)}&depth=${encodeURIComponent(depth)}&source=${encodeURIComponent(source)}`,
          { cache: "no-store" }
        )
        let body: unknown = null
        try { body = await res.json() } catch { body = null }
        if (!token.isCurrent()) return
        if (!res.ok || !isSquadEnvelope(body)) {
          deps.apply({ error: (isObj(body) && isStr(body.error) && body.error) || "Data skuad tidak dapat dimuat.", view: null })
          return
        }
        deps.apply({ view: body })
      } catch {
        if (token.isCurrent()) deps.apply({ error: "Data skuad tidak dapat dimuat.", view: null })
      } finally {
        if (token.isCurrent()) deps.apply({ loading: false })
      }
    },
  }
}
