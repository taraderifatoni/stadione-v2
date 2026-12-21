import { playbookGenerateSchema } from "../../../../../../lib/juara/validation.ts"
import { generatePlaybookSummary } from "../../../../../../lib/juara/playbook.ts"
import { assertNoEquity } from "../../../../../../lib/juara/export-meta.ts"
import { can } from "../../../../../../lib/juara/capabilities.ts"
import { authzResponse, requireCapability, requireRequestClubScope } from "../../../../../../lib/juara/server/authz.ts"
import type { JuaraRole } from "../../../../../../lib/juara/rbac.ts"
import { redactedJson } from "../../../../../../lib/juara/server/redacted-json.ts"

type AuthorizeResult =
  | { ok: true; userId: string; clubId: string; role: string }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }

export interface GenerateDeps {
  authorize: () => Promise<AuthorizeResult>
  resolveSavedEquity?: (clubId: string) => Promise<number | null>
}

export function equityInput(raw: any, canSeeEquity: boolean) {
  const provided = typeof raw?.guardrails?.equity === "number" && Number.isFinite(raw.guardrails.equity)
    && raw.guardrails.equity > 0
  // Sentinel only satisfies schema shape; it is NEVER used for a role that cannot see equity.
  const input = (provided && canSeeEquity) ? raw
    : { ...(raw || {}), guardrails: { ...(raw?.guardrails || {}), equity: 1 } }
  return { input, clientEquity: provided ? raw.guardrails.equity : null }
}

export function makeGeneratePOST(deps: GenerateDeps) {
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
    const summary = generatePlaybookSummary({ ...parsed.data,
      guardrails: { ...parsed.data.guardrails, equity } })
    try { assertNoEquity(summary) }
    catch { return Response.json({ error: "Ringkasan tidak aman untuk peran ini" }, { status: 500 }) }
    return redactedJson(summary, auth.role as JuaraRole)
  }
}

export async function resolveSavedEquity(clubId: string): Promise<number | null> {
  const { createClient } = await import("../../../../../../lib/supabase/server.ts")
  const { getActiveKey } = await import("../../../../../../lib/juara/keyring.ts")
  const { decryptField } = await import("../../../../../../lib/juara/field-crypto.ts")
  const keyring = getActiveKey()
  if (!keyring) return null
  const supabase = await createClient()
  const { data } = await supabase.from("juara_clubs").select("id,vision_finance_enc").eq("id", clubId).maybeSingle()
  const blob = data?.vision_finance_enc
  if (typeof blob !== "string" || !blob) return null
  try {
    const plaintext = decryptField(Buffer.from(blob.slice(2), "hex"), keyring.key, clubId,
      "juara_clubs", "vision_finance_enc", clubId)
    const finance = JSON.parse(plaintext) as Record<string, unknown>
    const e = finance.equity
    return typeof e === "number" && Number.isFinite(e) && e > 0 ? e : null
  } catch { return null }
}

export async function POST(request: Request) {
  return makeGeneratePOST({
    authorize: async () => {
      const { createClient } = await import("../../../../../../lib/supabase/server.ts")
      const auth = await requireCapability(await createClient(), "playbook.create")
      if (!auth.ok) return auth
      return { ok: true, userId: auth.userId, clubId: auth.clubId, role: auth.role }
    },
    resolveSavedEquity,
  })(request)
}
