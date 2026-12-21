import crypto from "node:crypto"
import { playbookGenerateSchema } from "../../../../../lib/juara/validation.ts"
import { buildPlaybookInsertRow, type PlaybookInsertRow } from "../../../../../lib/juara/playbook-save.ts"
import { equityInput, resolveSavedEquity as resolveFromSavedFinance } from "./generate/route.ts"
import { can } from "../../../../../lib/juara/capabilities.ts"
import { redactedJson } from "../../../../../lib/juara/server/redacted-json.ts"
import { getActiveKey } from "../../../../../lib/juara/keyring.ts"
import { authzResponse, requireCapability, requireRequestClubScope } from "../../../../../lib/juara/server/authz.ts"

type AuthorizeResult =
  | { ok: true; userId: string; clubId: string; role: string }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }
type WriteResult = { error?: { message?: string; code?: string } | null } | void

export interface SaveDeps {
  authorize: () => Promise<AuthorizeResult>
  resolveSavedEquity?: (clubId: string) => Promise<number | null>
  /** Injected only for tests; same write/error path as production, no early success return. */
  writer?: (row: PlaybookInsertRow) => Promise<WriteResult>
  /** Injected only for tests; production always uses the active keyring. */
  keyring?: Parameters<typeof buildPlaybookInsertRow>[3] | null
  newId?: () => string
}

async function productionWriter(row: PlaybookInsertRow): Promise<WriteResult> {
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
    return { error: rpc.error }
  }
  if (rpc.error) {
    const { error } = await supabase.from("juara_playbooks").insert(row).select("id").single()
    return error ? { error } : undefined
  }
  return undefined
}

export function makePlaybookPOST(deps: SaveDeps) {
  return async function POST(request: Request) {
    const auth = await deps.authorize()
    if (!auth.ok) return Response.json({ error: auth.error, code: auth.code }, { status: auth.status })

    let raw: any
    try { raw = await request.json() }
    catch { return Response.json({ error: "Invalid JSON body" }, { status: 400 }) }
    const scopeDenied = requireRequestClubScope(raw, auth.clubId)
    if (scopeDenied) return authzResponse(scopeDenied)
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

    const keyring = deps.keyring !== undefined ? deps.keyring : getActiveKey()
    if (!keyring) {
      return Response.json({ error: "Kunci enkripsi belum terpasang", code: "NO_ENCRYPTION_KEY" }, { status: 503 })
    }
    const id = deps.newId ? deps.newId() : crypto.randomUUID()
    const row = buildPlaybookInsertRow(authoritativeInput, auth.clubId, id, keyring)

    const written = deps.writer ? await deps.writer(row) : await productionWriter(row)
    if (written?.error) return Response.json({ error: "Gagal menyimpan Playbook" }, { status: 500 })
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
  return redactedJson({ ok: true, playbooks: data ?? [] }, auth.role)
}

export async function POST(request: Request) {
  return makePlaybookPOST({
    authorize: async () => {
      const { createClient } = await import("../../../../../lib/supabase/server.ts")
      const auth = await requireCapability(await createClient(), "playbook.create")
      if (!auth.ok) return auth
      return { ok: true, userId: auth.userId, clubId: auth.clubId, role: auth.role }
    },
    resolveSavedEquity: resolveFromSavedFinance,
  })(request)
}
