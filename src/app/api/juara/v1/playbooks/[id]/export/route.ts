import { requireCapability } from "../../../../../../../lib/juara/server/authz.ts"
import { exportHeaders, exportMetadata, type ExportMeta } from "../../../../../../../lib/juara/export-meta.ts"
import { summaryFromSaved } from "../../../../../../../lib/juara/saved-snapshot.ts"
import { productionSavedReader, type SavedReader } from "../../../../../../../lib/juara/saved-reader.ts"
import { buildBoardroomPdf } from "../../../../../../../lib/juara/pdf.ts"

type AuthorizeResult =
  | { ok: true; userId: string; clubId: string; role: string; email?: string | null }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }

export interface SavedExportDeps {
  authorize: () => Promise<AuthorizeResult>
  reader?: SavedReader
  meta?: (auth: AuthorizeResult) => ExportMeta
  buildPdf?: (summary: unknown, meta: ExportMeta) => Promise<Uint8Array>
}

export function makeSavedExportPOST(deps: SavedExportDeps) {
  return async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
    const auth = await deps.authorize()
    if (!auth.ok) return Response.json({ error: auth.error, code: auth.code }, { status: auth.status })
    const { id } = await ctx.params
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return Response.json({ error: "ID playbook tidak valid", code: "INVALID_ID" }, { status: 400 })
    }
    let snapshot
    try { snapshot = await (deps.reader || productionSavedReader)(auth.clubId, id) }
    catch { return Response.json({ error: "Gagal membaca snapshot tersimpan" }, { status: 500 }) }
    if (!snapshot) {
      return Response.json({ error: "Playbook tersimpan tidak ditemukan", code: "SNAPSHOT_NOT_FOUND" }, { status: 404 })
    }
    // Summary from PERSISTED fields only; downloader identity from CURRENT session, not saved row.
    const summary = summaryFromSaved(snapshot.snapshot, snapshot.currentClub.leagueTier)
    const meta = deps.meta
      ? deps.meta(auth)
      : exportMetadata({ id: auth.userId, email: auth.email }, auth.role)
    const build = deps.buildPdf || (async (s, m) => buildBoardroomPdf(s as never, m))
    const bytes = await build(summary, meta)
    return new Response(bytes as unknown as BodyInit, { status: 200, headers: exportHeaders() })
  }
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return makeSavedExportPOST({
    authorize: async () => {
      const { createClient } = await import("../../../../../../../lib/supabase/server.ts")
      const supabase = await createClient()
      const auth = await requireCapability(supabase, "export.standard")
      if (!auth.ok) return auth
      const { data } = await supabase.auth.getUser()
      return { ok: true, userId: auth.userId, clubId: auth.clubId, role: auth.role, email: data.user?.email ?? null }
    },
  })(request, ctx)
}
