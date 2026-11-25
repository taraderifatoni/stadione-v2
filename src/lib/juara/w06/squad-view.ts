import { buildAgeMatrix, computeGradeQuota } from "../formulas.ts"

export const COVERAGE_ROLES = ["GK", "RCB", "LCB", "RB", "LB", "CDM", "RCM", "LCM", "RW", "LW", "ST"] as const
export const DEPTHS = ["STARTER", "BACKUP", "U21_SHADOW"] as const
export type Depth = typeof DEPTHS[number]

export interface SquadPlayer {
  id: string
  full_name: string
  date_of_birth: string
  primary_role: string | null
  secondary_role: string | null
  current_ability_grade: string | null
  academy_readiness_index: number | null
  source_label: string | null
  source_row: number | null
  imported_at: string | null
}

export interface SquadView {
  label: "READ_ONLY"
  headcount: number
  coverageSlots: number
  roleGroups: Array<{ role: string; depth: Depth; playerId: string | null; playerName: string | null }>
  gaps: Array<{ role: string; depth: Depth }>
  ungrouped: number
  ageMatrix: Array<{ bracket: string; percent: number; slots: number }>
  gradeQuota: ReturnType<typeof computeGradeQuota>
  fit: Array<{ playerId: string; role: string; depth: Depth | null; explanation: string }>
  filters: { role: string; depth: string; source: string }
  rows: Array<SquadPlayer & { role: string; depth: Depth | null; fit: string }>
}

const AGE_BRACKETS = ["17-21", "22-24", "25-29", "30-33"]

function ageOf(dob: string, now: Date) {
  const d = new Date(`${dob}T00:00:00Z`)
  let age = now.getUTCFullYear() - d.getUTCFullYear()
  const m = now.getUTCMonth() - d.getUTCMonth()
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--
  return age
}

function bracketOf(age: number) {
  if (age <= 21) return AGE_BRACKETS[0]
  if (age <= 24) return AGE_BRACKETS[1]
  if (age <= 29) return AGE_BRACKETS[2]
  return AGE_BRACKETS[3]
}

/** Pure read-only squad projection: headcount counts each player ID once; coverage may reuse a player. */
export function buildSquadView(
  players: SquadPlayer[],
  options: { horizonYears: 1 | 3; target: "CHAMPION_1Y" | "SUSTAINABLE_3Y"; now?: Date; filters?: { role?: string; depth?: string; source?: string } }
): SquadView {
  const unique = new Map<string, SquadPlayer>()
  for (const p of players) if (p?.id && !unique.has(p.id)) unique.set(p.id, p)
  const all = [...unique.values()]
  const byRole = new Map<string, SquadPlayer[]>()
  for (const p of all) {
    const primary = (p.primary_role ?? "").trim().toUpperCase()
    const secondary = (p.secondary_role ?? "").trim().toUpperCase()
    const role = COVERAGE_ROLES.includes(primary as never) ? primary
      : COVERAGE_ROLES.includes(secondary as never) ? secondary : "" 
    if (!role) continue
    const list = byRole.get(role) ?? []
    list.push(p); byRole.set(role, list)
  }
  for (const list of byRole.values()) {
    list.sort((a, b) => (b.academy_readiness_index ?? -1) - (a.academy_readiness_index ?? -1)
      || String(a.id).localeCompare(String(b.id)))
  }
  const assigned = new Map<string, { role: string; depth: Depth }>()
  const roleGroups: SquadView["roleGroups"] = []
  const gaps: SquadView["gaps"] = []
  for (const role of COVERAGE_ROLES) {
    const list = byRole.get(role) ?? []
    DEPTHS.forEach((depth, i) => {
      const p = list[i]
      if (p) {
        assigned.set(p.id, { role, depth })
        roleGroups.push({ role, depth, playerId: p.id, playerName: p.full_name })
      } else {
        gaps.push({ role, depth })
        roleGroups.push({ role, depth, playerId: null, playerName: null })
      }
    })
  }
  const now = options.now ?? new Date()
  const fit = all.map((p) => {
    const a = assigned.get(p.id)
    const age = ageOf(p.date_of_birth, now)
    return {
      playerId: p.id,
      role: a?.role ?? "UNGROUPED",
      depth: a?.depth ?? null,
      explanation: `Depth = heuristik turunan dari ARI/urutan, bukan penilaian kecocokan authoritative. `
        + `Peran ${a?.role ?? "tidak diketahui"} dari ${p.primary_role ?? "—"}${p.secondary_role ? ` / sekunder ${p.secondary_role} (fallback bila primer tidak cocok)` : ""}; `
        + `baris tanpa peran yang dikenal tetap UNGROUPED dan tidak diberi fit. `
        + `usia ${age} (${bracketOf(age)}), grade ${p.current_ability_grade ?? "—"}, ARI ${p.academy_readiness_index ?? "—"}.`,
    }
  })
  const filters = {
    role: options.filters?.role ?? "ALL",
    depth: options.filters?.depth ?? "ALL",
    source: options.filters?.source ?? "ALL",
  }
  const fitById = new Map(fit.map((f) => [f.playerId, f]))
  const rows = all
    .filter((p) => filters.role === "ALL" || fitById.get(p.id)?.role === filters.role)
    .filter((p) => filters.depth === "ALL" || fitById.get(p.id)?.depth === filters.depth)
    .filter((p) => filters.source === "ALL" || p.source_label === filters.source)
    .map((p) => ({ ...p, role: fitById.get(p.id)?.role ?? "UNGROUPED",
      depth: fitById.get(p.id)?.depth ?? null, fit: fitById.get(p.id)?.explanation ?? "" }))
  return {
    label: "READ_ONLY",
    headcount: all.length,
    coverageSlots: COVERAGE_ROLES.length * DEPTHS.length,
    roleGroups, gaps,
    ungrouped: all.filter((p) => !assigned.has(p.id)).length,
    ageMatrix: buildAgeMatrix(27, options.horizonYears),
    gradeQuota: computeGradeQuota(options.target),
    fit, filters, rows,
  }
}
