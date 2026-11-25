import { requireCapability } from "../../../../../../../lib/juara/server/authz.ts"
import { previewImport, W05_MAX_EXISTING_KEYS, W05_MAX_FILE_BYTES } from "../../../../../../../lib/juara/w05/player-import.ts"

const MAX_REQUEST_BYTES = W05_MAX_FILE_BYTES + 512 * 1024

type Authorize =
  | { ok: true; clubId: string; role: string; userId: string }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }

export interface PreviewDeps {
  authorize: () => Promise<Authorize>
  preview?: typeof previewImport
}

const bad = (message: string, code = "INVALID_ENVELOPE") =>
  Response.json({ error: message, code }, { status: 400 })

/** PREVIEW_ONLY control flow: no writer, no RPC, no DB insert. Tenant id comes only from membership. */
export function makePreviewPOST(deps: PreviewDeps) {
  return async function POST(request: Request) {
    const auth = await deps.authorize()
    if (!auth.ok) return Response.json({ error: auth.error, code: auth.code }, { status: auth.status })
    const declared = Number(request.headers.get("content-length") ?? 0)
    if (Number.isFinite(declared) && declared > MAX_REQUEST_BYTES) {
      return bad("Badan permintaan terlalu besar.", "REQUEST_TOO_LARGE")
    }
    if (!request.body) return bad("Badan permintaan kosong.")
    const reader = request.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > MAX_REQUEST_BYTES) {
          await reader.cancel()
          return bad("Badan permintaan terlalu besar.", "REQUEST_TOO_LARGE")
        }
        chunks.push(value)
      }
    } catch { return bad("Badan permintaan tidak dapat dibaca.") }
    const text = Buffer.concat(chunks).toString("utf8")
    let raw: unknown
    try { raw = JSON.parse(text) }
    catch { return bad("JSON tidak valid.") }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return bad("Envelope permintaan harus objek.")
    const body = raw as Record<string, unknown>
    if (typeof body.csv !== "string") return bad("csv wajib berupa string.")
    if (typeof body.seasonLabel !== "string") return bad("seasonLabel wajib berupa string.")
    if (body.sourceLabel !== "TEMPLATE_PRD" && body.sourceLabel !== "INPUT_MANUAL_KLUB") {
      return bad("sourceLabel tidak dikenal.", "INVALID_SOURCE_LABEL")
    }
    let existingNaturalKeys: string[] = []
    if (body.existingNaturalKeys !== undefined) {
      if (!Array.isArray(body.existingNaturalKeys)) return bad("existingNaturalKeys wajib array.")
      if (body.existingNaturalKeys.length > W05_MAX_EXISTING_KEYS) return bad("Terlalu banyak existingNaturalKeys.", "TOO_MANY_EXISTING_KEYS")
      if (!body.existingNaturalKeys.every((k) => typeof k === "string")) return bad("existingNaturalKeys harus string.")
      existingNaturalKeys = body.existingNaturalKeys as string[]
    }
    const result = (deps.preview ?? previewImport)({
      csvText: body.csv,
      // Client-supplied club_id is deliberately ignored.
      clubId: auth.clubId,
      seasonLabel: body.seasonLabel,
      sourceLabel: body.sourceLabel,
      existingNaturalKeys,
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
