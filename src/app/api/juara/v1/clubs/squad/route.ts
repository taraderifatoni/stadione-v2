import type { JuaraRole } from "../../../../../../lib/juara/rbac.ts"
import { redactedJson } from "../../../../../../lib/juara/server/redacted-json.ts"
import { requireCapability, authzResponse } from "../../../../../../lib/juara/server/authz.ts"
import { buildSquadView, type SquadPlayer } from "../../../../../../lib/juara/w06/squad-view.ts"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export const SQUAD_LIMIT = 2000

export function validPlayer(value: unknown): value is SquadPlayer {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const p = value as Record<string, unknown>
  return typeof p.id === "string" && UUID.test(p.id)
    && typeof p.full_name === "string" && p.full_name.length > 0
    && typeof p.date_of_birth === "string" && !Number.isNaN(Date.parse(p.date_of_birth))
    && (p.primary_role === null || typeof p.primary_role === "string")
    && (p.secondary_role === null || typeof p.secondary_role === "string")
    && (p.current_ability_grade === null || typeof p.current_ability_grade === "string")
    && (p.academy_readiness_index === null || typeof p.academy_readiness_index === "number")
    && (p.source_label === null || typeof p.source_label === "string")
    && (p.source_row === null || typeof p.source_row === "number")
    && typeof p.imported_at === "string"
}

type AuthorizeResult =
  | { ok: true; userId: string; clubId: string; role: string }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }

interface DbResult<T> { data: T | null; error: { message?: string; code?: string } | null }
interface SquadQuery<T = unknown> {
  select(columns: string): SquadQuery<T>
  eq(column: string, value: unknown): SquadQuery<T>
  not(column: string, operator: string, value: unknown): SquadQuery<T>
  order(column: string, options: { ascending: boolean }): SquadQuery<T>
  limit(count: number): SquadQuery<T>
  maybeSingle(): Promise<DbResult<T>>
  then<TResult1 = DbResult<T>, TResult2 = never>(
    onfulfilled?: ((value: DbResult<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2>
}
interface SquadDb { from(table: string): SquadQuery }

export interface SquadDeps {
  authorize: () => Promise<AuthorizeResult>
  /** Injected only for handler tests; production always uses the authenticated Supabase client. */
  db?: SquadDb
}

/** Actual GET handler with injectable authorization/data access. Tenant is ALWAYS membership-derived. */
export function makeSquadGET(deps: SquadDeps) {
  return async function GET(request: Request) {
    const auth = await deps.authorize()
    if (!auth.ok) return authzResponse(auth as Parameters<typeof authzResponse>[0])

    const db = deps.db ?? await (async () => {
      const { createClient } = await import("../../../../../../lib/supabase/server.ts")
      return createClient() as unknown as SquadDb
    })()

    const url = new URL(request.url)
    // Client-supplied club_id is deliberately ignored; only role/depth/source are filter inputs.
    const filters = {
      role: url.searchParams.get("role") ?? "ALL",
      depth: url.searchParams.get("depth") ?? "ALL",
      source: url.searchParams.get("source") ?? "ALL",
    }

    // Fetch limit+1 so exactly-2000 and more-than-2000 are distinguishable.
    const playerResult = await db.from("juara_players")
      .select("id,full_name,date_of_birth,primary_role,secondary_role,current_ability_grade,academy_readiness_index,source_label,source_row,imported_at")
      .eq("club_id", auth.clubId)
      .not("imported_at", "is", null)
      .order("imported_at", { ascending: false })
      .limit(SQUAD_LIMIT + 1)

    if (playerResult.error || !Array.isArray(playerResult.data)) {
      return Response.json({ error: "Data skuad tidak dapat dimuat", code: "SQUAD_UNAVAILABLE" }, { status: 500 })
    }
    const truncated = playerResult.data.length > SQUAD_LIMIT
    const rows = truncated ? playerResult.data.slice(0, SQUAD_LIMIT) : playerResult.data
    if (!rows.every(validPlayer)) {
      return Response.json({ error: "Data skuad tidak valid", code: "SQUAD_INVALID" }, { status: 500 })
    }

    const pbResult = await db.from("juara_playbooks")
      .select("target_sporting_outcome,horizon_years").eq("club_id", auth.clubId)
      .order("created_at", { ascending: false }).limit(1).maybeSingle()
    if (pbResult.error) {
      return Response.json({ error: "Target tersimpan tidak dapat dibaca", code: "SQUAD_UNAVAILABLE" }, { status: 500 })
    }
    const pb = pbResult.data as { target_sporting_outcome?: string; horizon_years?: number } | null
    const horizonYears = pb?.horizon_years === 3 ? 3 : 1
    const target = horizonYears === 1 && pb?.target_sporting_outcome === "CHAMPION" ? "CHAMPION_1Y" : "SUSTAINABLE_3Y"
    const view = buildSquadView(rows as SquadPlayer[], { horizonYears, target,
      filters: { role: filters.role, depth: filters.depth, source: filters.source } })
    return redactedJson({
      ok: true, ...view,
      truncated,
      limit: SQUAD_LIMIT,
      targetSource: pb ? "SAVED_PLAYBOOK" : "DEFAULT_ASSUMPTION",
      season: { source: "W05_COMMITTED_ROWS_UNVERIFIED_SEASON", verified: false, clubId: auth.clubId,
        note: "Musim tidak diverifikasi: hanya baris hasil commit yang dibaca; tidak ada join ke juara_seasons." },
      sourceNote: "Hanya baris dengan imported_at (hasil commit) yang ditampilkan; preview tidak masuk roster.",
    }, auth.role as JuaraRole)
  }
}

export async function GET(request: Request) {
  return makeSquadGET({
    authorize: async () => {
      const { createClient } = await import("../../../../../../lib/supabase/server.ts")
      const auth = await requireCapability(await createClient(), "squad.read")
      if (!auth.ok) return auth
      return { ok: true, userId: auth.userId, clubId: auth.clubId, role: auth.role }
    },
  })(request)
}
