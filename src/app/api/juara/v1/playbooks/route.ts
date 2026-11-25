import crypto from "node:crypto"
import { playbookGenerateSchema } from "../../../../../lib/juara/validation.ts"
import { buildPlaybookInsertRow, type PlaybookInsertRow } from "../../../../../lib/juara/playbook-save.ts"
import { equityInput, resolveSavedEquity as resolveFromSavedFinance } from "./generate/route.ts"
import { can } from "../../../../../lib/juara/capabilities.ts"
import { getActiveKey } from "../../../../../lib/juara/keyring.ts"
import { authzResponse, requireCapability } from "../../../../../lib/juara/server/authz.ts"

type AuthorizeResult =
  | { ok: true; userId: string; clubId: string; role: string }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }

export interface SaveDeps {
  authorize: () => Promise<AuthorizeResult>
  resolveSavedEquity?: (clubId: string) => Promise<number | null>
  buildRow?: (input: any, clubId: string, rowId: string, keyring: any) => PlaybookInsertRow
  newId?: () => string
}

export function makePlaybookPOST(deps: SaveDeps) {
  return async function POST(request: Request) {
    const auth = await deps.authorize()
    if (!auth.ok) return Response.json({ error: auth.error, code: auth.code }, { status: auth.status })

    let raw: any
    try { raw = await request.json() }
    catch { return Response.json({ error: "Invalid JSON body" }, { status: 400 }) }
    const canSeeEquity = can("salary.read", auth.role as never)
    const { input, clientEquity } = equityInput(raw, canSeeEquity)
    const parsed = playbookGenerateSchema.safeParse(input)
    if (!parsed.success) {
      return Response.json({ error: "Invalid payload", issues: parsed.error.issues }, { status: 400 })
    }
    const equity = canSeeEquity ? clientEquity : await deps.resolveSavedEquity?.(auth.clubId)
    if (typeof equity !== "number" || !Number.isFinite(equity) || equity <= 0) {
      return Response.json({ error: "Equity klub tidak tersedia untuk peran ini", code: "EQUITY_UNAVAILABLE" }, { status: 422 })
    }
    const authoritativeInput = { ...parsed.data, guardrails: { ...parsed.data.guardrails, equity } }

    const injected = typeof deps.buildRow === "function"
    const keyring: any = injected ? {} : getActiveKey()
    if (!keyring) {
      return Response.json({ error: "Kunci enkripsi belum terpasang", code: "NO_ENCRYPTION_KEY" }, { status: 503 })
    }
    const id = deps.newId ? deps.newId() : crypto.randomUUID()
    const row = deps.buildRow
      ? deps.buildRow(authoritativeInput, auth.clubId, id, keyring)
      : buildPlaybookInsertRow(authoritativeInput, auth.clubId, id, keyring)

    if (injected) return Response.json({ ok: true, id, saved_equity: equity }, { status: 201 })
    const { createClient } = await import("../../../../../lib/supabase/server.ts")
    const supabase = await createClient()
    const rpc = await supabase.rpc("juara_insert_playbook", {
      p_id: row.id, p_club_id: row.club_id, p_version_name: row.version_name,
      p_horizon_years: row.horizon_years, p_target_sporting_outcome: row.target_sporting_outcome,
      p_tactical_dna_type: row.tactical_dna_type, p_base_formation: row.base_formation,
      p_philosophy_star_pct: row.philosophy_star_pct, p_philosophy_prime_pct: row.philosophy_prime_pct,
      p_philosophy_academy_pct: row.philosophy_academy_pct,
      p_owner_equity_injection_enc: row.owner_equity_injection_enc,
      p_tactical_profile_enc: row.tactical_profile_enc,
      p_scr_max_threshold_pct: row.scr_max_threshold_pct,
    })
    if (rpc.error && rpc.error.code !== "PGRST202" && !/could not find the function/i.test(rpc.error.message ?? "")) {
      return Response.json({ error: "Gagal menyimpan Playbook" }, { status: 500 })
    }
    if (rpc.error) {
      const { error } = await supabase.from("juara_playbooks").insert(row).select("id").single()
      if (error) return Response.json({ error: "Gagal menyimpan Playbook" }, { status: 500 })
    }
    return Response.json({ ok: true, id }, { status: 201 })
  }
}

export async function GET() {
  const { createClient } = await import("../../../../../lib/supabase/server.ts")
  const supabase = await createClient()
  const auth = await requireCapability(supabase, "playbook.read")
  if (!auth.ok) {
    if (auth.code === "NO_CLUB") return Response.json({ ok: true, playbooks: [] })
    return authzResponse(auth)
  }
  const { data, error } = await supabase
    .from("juara_playbooks")
    .select("id, version_name, horizon_years, target_sporting_outcome, tactical_dna_type, status, created_at")
    .eq("club_id", auth.clubId)
    .order("created_at", { ascending: false })
    .limit(50)
  if (error) return Response.json({ error: "Gagal membaca playbook" }, { status: 500 })
  return Response.json({ ok: true, playbooks: data ?? [] })
}

export async function POST(request: Request) {
  return makePlaybookPOST({
    authorize: async () => {
      const { createClient } = await import("../../../../../lib/supabase/server.ts")
      const supabase = await createClient()
      const auth = await requireCapability(supabase, "playbook.create")
      if (!auth.ok) return auth
      return { ok: true, userId: auth.userId, clubId: auth.clubId, role: auth.role }
    },
    resolveSavedEquity: resolveFromSavedFinance,
  })(request)
}
