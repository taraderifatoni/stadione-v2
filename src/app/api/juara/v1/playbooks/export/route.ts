import { playbookGenerateSchema } from "../../../../../../lib/juara/validation.ts"
import { generatePlaybookSummary } from "../../../../../../lib/juara/playbook.ts"
import { buildBoardroomPdf } from "../../../../../../lib/juara/pdf.ts"
import { assertNoEquity, exportHeaders, exportMetadata, type ExportMeta } from "../../../../../../lib/juara/export-meta.ts"
import { can } from "../../../../../../lib/juara/capabilities.ts"
import { authzResponse, requireCapability } from "../../../../../../lib/juara/server/authz.ts"
import { equityInput, resolveSavedEquity } from "../generate/route.ts"

type AuthorizeResult =
  | { ok: true; userId: string; clubId: string; role: string; email?: string | null }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }

export interface ExportDeps {
  authorize: () => Promise<AuthorizeResult>
  resolveSavedEquity?: (clubId: string) => Promise<number | null>
  meta?: (auth: AuthorizeResult, now?: Date) => ExportMeta
  buildPdf?: (summary: unknown, meta: ExportMeta) => Promise<Uint8Array>
}

export function makeExportPOST(deps: ExportDeps) {
  const build = deps.buildPdf || (async (summary, meta) => buildBoardroomPdf(summary as never, meta))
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
    const summary = generatePlaybookSummary({ ...parsed.data,
      guardrails: { ...parsed.data.guardrails, equity } })
    try { assertNoEquity(summary) }
    catch { return Response.json({ error: "Ringkasan tidak aman untuk peran ini" }, { status: 500 }) }

    const meta = deps.meta
      ? deps.meta(auth)
      : exportMetadata({ id: auth.userId, email: auth.email }, auth.role)
    const bytes = await build(summary, meta)
    return new Response(bytes as unknown as BodyInit, { status: 200, headers: exportHeaders() })
  }
}

export async function POST(request: Request) {
  return makeExportPOST({
    authorize: async () => {
      const { createClient } = await import("../../../../../../lib/supabase/server.ts")
      const supabase = await createClient()
      const auth = await requireCapability(supabase, "export.standard")
      if (!auth.ok) return auth
      const { data } = await supabase.auth.getUser()
      return { ok: true, userId: auth.userId, clubId: auth.clubId, role: auth.role,
        email: data.user?.email ?? null }
    },
    resolveSavedEquity,
  })(request)
}
