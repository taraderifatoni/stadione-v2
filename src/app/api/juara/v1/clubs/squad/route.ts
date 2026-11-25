import { requireCapability, authzResponse } from "../../../../../../lib/juara/server/authz.ts"
import { buildSquadView, type SquadPlayer } from "../../../../../../lib/juara/w06/squad-view.ts"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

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

export async function GET(request: Request) {
  const { createClient } = await import("../../../../../../lib/supabase/server.ts")
  const supabase = await createClient()
  const auth = await requireCapability(supabase, "squad.read")
  if (!auth.ok) return authzResponse(auth)
  const url = new URL(request.url)
  const filters = {
    role: url.searchParams.get("role") ?? "ALL",
    depth: url.searchParams.get("depth") ?? "ALL",
    source: url.searchParams.get("source") ?? "ALL",
  }
  const { data, error } = await supabase.from("juara_players")
    .select("id,full_name,date_of_birth,primary_role,secondary_role,current_ability_grade,academy_readiness_index,source_label,source_row,imported_at")
    .eq("club_id", auth.clubId).not("imported_at", "is", null)
    .order("imported_at", { ascending: false }).limit(2000)
  if (error || !Array.isArray(data)) {
    return Response.json({ error: "Data skuad tidak dapat dimuat", code: "SQUAD_UNAVAILABLE" }, { status: 500 })
  }
  if (!data.every(validPlayer)) {
    return Response.json({ error: "Data skuad tidak valid", code: "SQUAD_INVALID" }, { status: 500 })
  }
  const { data: pb, error: pbError } = await supabase.from("juara_playbooks")
    .select("target_sporting_outcome,horizon_years").eq("club_id", auth.clubId)
    .order("created_at", { ascending: false }).limit(1).maybeSingle()
  if (pbError) {
    return Response.json({ error: "Target tersimpan tidak dapat dibaca", code: "SQUAD_UNAVAILABLE" }, { status: 500 })
  }
  const horizonYears = pb?.horizon_years === 3 ? 3 : 1
  const target = horizonYears === 1 && pb?.target_sporting_outcome === "CHAMPION" ? "CHAMPION_1Y" : "SUSTAINABLE_3Y"
  const view = buildSquadView(data, { horizonYears, target,
    filters: { role: filters.role, depth: filters.depth, source: filters.source } })
  return Response.json({ ok: true, ...view,
    truncated: data.length === 2000,
    targetSource: pb ? "SAVED_PLAYBOOK" : "DEFAULT_ASSUMPTION",
    season: { source: "W05_COMMITTED_ROWS_UNVERIFIED_SEASON", verified: false, clubId: auth.clubId,
      note: "Musim tidak diverifikasi: hanya baris hasil commit yang dibaca; tidak ada join ke juara_seasons." },
    sourceNote: "Hanya baris dengan imported_at (hasil commit) yang ditampilkan; preview tidak masuk roster." })
}
