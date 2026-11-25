import { requireCapability } from "../../../../../../../lib/juara/server/authz.ts"
import { previewImport } from "../../../../../../../lib/juara/w05/player-import.ts"

type Authorize =
  | { ok: true; clubId: string; role: string; userId: string }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }

export interface PreviewDeps {
  authorize: () => Promise<Authorize>
  preview?: typeof previewImport
}

/** PREVIEW_ONLY control flow: no writer, no RPC, no DB insert. Tenant id comes only from membership. */
export function makePreviewPOST(deps: PreviewDeps) {
  return async function POST(request: Request) {
    const auth = await deps.authorize()
    if (!auth.ok) return Response.json({ error: auth.error, code: auth.code }, { status: auth.status })
    let raw: Record<string, unknown>
    try { raw = await request.json() }
    catch { return Response.json({ error: "Invalid JSON body" }, { status: 400 }) }
    const result = (deps.preview ?? previewImport)({
      csvText: typeof raw.csv === "string" ? raw.csv : "",
      // Client-supplied club_id is deliberately ignored.
      clubId: auth.clubId,
      seasonLabel: typeof raw.seasonLabel === "string" ? raw.seasonLabel : "",
      sourceLabel: raw.sourceLabel === "INPUT_MANUAL_KLUB" ? "INPUT_MANUAL_KLUB" : "TEMPLATE_PRD",
      existingNaturalKeys: Array.isArray(raw.existingNaturalKeys)
        ? raw.existingNaturalKeys.filter((k): k is string => typeof k === "string") : [],
    })
    return Response.json(result)
  }
}

export async function POST(request: Request) {
  return makePreviewPOST({
    authorize: async () => {
      const { createClient } = await import("../../../../../../../lib/supabase/server.ts")
      const auth = await requireCapability(await createClient(), "squad.read")
      if (!auth.ok) return auth
      return { ok: true, userId: auth.userId, clubId: auth.clubId, role: auth.role }
    },
  })(request)
}
