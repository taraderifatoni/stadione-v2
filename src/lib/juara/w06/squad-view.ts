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
  ageAssumption: { asOf: string; rule: "STRICT_UNDER_21"; note: string }
}

const AGE_BRACKETS = ["17-21", "22-24", "25-29", "30-33"] as const
const BELOW_17 = "below17"
const ABOVE_33 = "above33"

function ageOf(dob: string, now: Date) {
  const d = new Date(`${dob}T00:00:00Z`)
  let age = now.getUTCFullYear() - d.getUTCFullYear()
  const m = now.getUTCMonth() - d.getUTCMonth()
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--
  return age
}

function bracketOf(age: number) {
  if (age < 17) return BELOW_17
  if (age <= 21) return AGE_BRACKETS[0]
  if (age <= 24) return AGE_BRACKETS[1]
  if (age <= 29) return AGE_BRACKETS[2]
  if (age <= 33) return AGE_BRACKETS[3]
  return ABOVE_33
}

function knownRole(player: SquadPlayer) {
  const primary = (player.primary_role ?? "").trim().toUpperCase()
  const secondary = (player.secondary_role ?? "").trim().toUpperCase()
  if (COVERAGE_ROLES.includes(primary as never)) return primary
  // Explicit slice limitation: secondary is fallback only, never a tactical optimiser.
  if (COVERAGE_ROLES.includes(secondary as never)) return secondary
  return ""
}

/**
 * Pure read-only squad projection. Headcount counts each player ID once;
 * 33 coverage slots are depth cells, not a second player count.
 * Depth is a derived ARI/order heuristic, not an authoritative fit judgement.
 */
export function buildSquadView(
  players: SquadPlayer[],
  options: { horizonYears: 1 | 3; target: "CHAMPION_1Y" | "SUSTAINABLE_3Y"; now?: Date; filters?: { role?: string; depth?: string; source?: string } }
): SquadView {
  const unique = new Map<string, SquadPlayer>()
  for (const p of players) if (p?.id && !unique.has(p.id)) unique.set(p.id, p)
  const all = [...unique.values()]
  const now = options.now ?? new Date()
  const ageById = new Map<string, number>()
  for (const p of all) ageById.set(p.id, ageOf(p.date_of_birth, now))

  const roleById = new Map<string, string>()
  const byRole = new Map<string, SquadPlayer[]>()
  for (const p of all) {
    const role = knownRole(p)
    if (!role) continue
    roleById.set(p.id, role)
    const list = byRole.get(role) ?? []
    list.push(p)
    byRole.set(role, list)
  }
  for (const list of byRole.values()) {
    list.sort((a, b) => (b.academy_readiness_index ?? -1) - (a.academy_readiness_index ?? -1)
      || String(a.id).localeCompare(String(b.id)))
  }

  const depthById = new Map<string, Depth>()
  const used = new Set<string>()
  const roleGroups: SquadView["roleGroups"] = []
  const gaps: SquadView["gaps"] = []

  const fill = (role: string, depth: Depth, pool: SquadPlayer[]) => {
    const p = pool.find((candidate) => !used.has(candidate.id))
    if (!p) {
      gaps.push({ role, depth })
      roleGroups.push({ role, depth, playerId: null, playerName: null })
      return
    }
    used.add(p.id)
    depthById.set(p.id, depth)
    roleGroups.push({ role, depth, playerId: p.id, playerName: p.full_name })
  }

  for (const role of COVERAGE_ROLES) {
    const list = byRole.get(role) ?? []
    // STARTER/BACKUP are the top two of the FULL role pool, regardless of age.
    // This limited ARI/order heuristic is not a football-eligibility rule.
    fill(role, "STARTER", list)
    fill(role, "BACKUP", list)
    // Only after senior allocation: remaining unused under21 candidates may fill U21.
    // Prototype assumption: strict age < 21 at `now`; not a league-eligibility rule.
    const under21Remaining = list.filter((p) => (ageById.get(p.id) ?? 0) < 21)
    fill(role, "U21_SHADOW", under21Remaining)
  }

  const asOf = now.toISOString()
  const fit = all.map((p) => {
    const role = roleById.get(p.id) ?? "UNGROUPED"
    const depth = depthById.get(p.id) ?? null
    const age = ageById.get(p.id) ?? -1
    const depthText = depth
      ? `depth ${depth}`
      : role === "UNGROUPED"
        ? "tanpa peran yang dikenal"
        : "tanpa depth (di luar slot STARTER/BACKUP dan bukan U21 yang memenuhi asumsi)"
    return {
      playerId: p.id,
      role,
      depth,
      explanation: `Heuristik turunan dari ARI/urutan, bukan penilaian kecocokan authoritative. `
        + `Peran ${role} dari ${p.primary_role ?? "—"}${p.secondary_role ? ` / sekunder ${p.secondary_role} (fallback bila primer tidak dikenal)` : ""}; ${depthText}. `
        + `usia ${age} (${bracketOf(age)}), grade ${p.current_ability_grade ?? "—"}, ARI ${p.academy_readiness_index ?? "—"}. `
        + `U21_SHADOW memakai asumsi prototipe usia < 21 pada ${asOf}; bukan eligibilitas liga.`,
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
    ungrouped: all.filter((p) => !roleById.has(p.id)).length,
    ageMatrix: buildAgeMatrix(27, options.horizonYears),
    gradeQuota: computeGradeQuota(options.target),
    fit, filters, rows,
    ageAssumption: {
      asOf,
      rule: "STRICT_UNDER_21",
      note: "Asumsi prototipe untuk slot U21, bukan aturan eligibilitas liga.",
    },
  }
}
