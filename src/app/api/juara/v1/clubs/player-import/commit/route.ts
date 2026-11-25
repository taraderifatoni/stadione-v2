import { requireCapability } from "../../../../../../../lib/juara/server/authz.ts"
import { payloadSha256, type CommitInput } from "../../../../../../../lib/juara/w05/import-payload.ts"

type Authorize =
  | { ok: true; clubId: string; role: string; userId: string }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }

export type RpcResult = { data?: any; error?: { message?: string; code?: string } | null } | void
export interface CommitDeps {
  authorize: () => Promise<Authorize>
  writer?: (args: {
    idempotencyKey: string; seasonId: string; payloadSha256: string; rows: unknown[]
  }) => Promise<RpcResult>
}

const bad = (message: string, code = "INVALID_ENVELOPE") => Response.json({ error: message, code }, { status: 400 })

const MAX_REQUEST_BYTES = 1024 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Strict server ack: only an exact, mutually exclusive, cardinality-consistent result is success. */
function parseAck(data: unknown, expectedKey: string, expectedSeason: string): { committed: boolean; replay: boolean; savedIds: string[]; count: number } | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null
  const d = data as Record<string, unknown>
  if (typeof d.committed !== "boolean" || typeof d.replay !== "boolean") return null
  // Exactly one must be true: success XOR replay. false/false and true/true are both invalid.
  if (d.committed === d.replay) return null
  if (d.idempotency_key !== expectedKey || d.season_id !== expectedSeason) return null
  const ids = d.saved_ids
  if (!Array.isArray(ids) || ids.length === 0) return null
  if (!ids.every((id) => typeof id === "string" && UUID.test(id))) return null
  if (new Set(ids).size !== ids.length) return null
  if (!Number.isSafeInteger(d.count) || d.count !== ids.length) return null
  return { committed: d.committed, replay: d.replay, savedIds: ids as string[], count: ids.length }
}

/** COMMIT_EXECUTED only after the atomic RPC returns. No preview rows are written here directly. */
export function makeCommitPOST(deps: CommitDeps) {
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
        if (total > MAX_REQUEST_BYTES) { await reader.cancel(); return bad("Badan permintaan terlalu besar.", "REQUEST_TOO_LARGE") }
        chunks.push(value)
      }
    } catch { return bad("Badan permintaan tidak dapat dibaca.") }
    let raw: unknown
    try { raw = JSON.parse(Buffer.concat(chunks).toString("utf8")) }
    catch { return bad("JSON tidak valid.") }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return bad("Envelope harus objek.")
    const body = raw as Record<string, unknown>
    if (typeof body.idempotencyKey !== "string" || body.idempotencyKey.length < 4 || body.idempotencyKey.length > 200) {
      return bad("idempotencyKey wajib 4–200 karakter.")
    }
    if (typeof body.seasonId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.seasonId)) return bad("seasonId tidak valid.")
    const rows = body.rows
    if (!Array.isArray(rows)) return bad("rows wajib array.")
    if (rows.length === 0) return bad("Tidak ada baris untuk dikomit.", "NO_ACCEPTED_ROWS")
    if (!rows.every((r) => r && typeof r === "object" && !Array.isArray(r))) return bad("Baris tidak valid.")
    // ALL OR NOTHING: a rejected/quarantined row anywhere blocks the whole import.
    if (rows.some((r) => (r as Record<string, unknown>).valid !== true)) {
      return bad("Sebagian baris ditolak/dikarantina; perbaiki dan pratinjau ulang.", "ALL_OR_NOTHING")
    }
    const input: CommitInput = {
      idempotencyKey: body.idempotencyKey,
      seasonId: body.seasonId,
      rows: rows as Array<Record<string, unknown>>,
    }
    const hash = payloadSha256(input)
    let attemptedRpc = 0
    let result: RpcResult
    try {
      attemptedRpc++
      if (deps.writer) {
        result = await deps.writer({ idempotencyKey: input.idempotencyKey, seasonId: input.seasonId,
          payloadSha256: hash, rows: input.rows })
      } else {
        const { createClient } = await import("../../../../../../../lib/supabase/server.ts")
        const supabase = await createClient()
        result = await supabase.rpc("juara_commit_player_import", {
          p_idempotency_key: input.idempotencyKey, p_season_id: input.seasonId,
          p_payload_sha256: hash, p_rows: input.rows,
        })
      }
    } catch {
      // The RPC may have committed before the transport failed: outcome is genuinely unknown.
      return Response.json({ error: "Hasil impor tidak dapat dipastikan", code: "COMMIT_UNKNOWN",
        outcome: "UNKNOWN", attemptedRpc, committedWrites: null,
        retryKey: input.idempotencyKey, savedIds: [] }, { status: 502 })
    }
    if (result?.error) {
      return Response.json({ error: "Hasil impor tidak dapat dipastikan", code: "COMMIT_UNKNOWN",
        outcome: "UNKNOWN", rpcCode: result.error.code ?? null, attemptedRpc,
        committedWrites: null, retryKey: input.idempotencyKey, savedIds: [] }, { status: 502 })
    }
    const ack = parseAck(result?.data, input.idempotencyKey, input.seasonId)
    if (!ack) {
      return Response.json({ error: "Acknowledgment RPC tidak valid", code: "COMMIT_UNKNOWN",
        outcome: "UNKNOWN", attemptedRpc, committedWrites: null,
        retryKey: input.idempotencyKey, savedIds: [] }, { status: 502 })
    }
    return Response.json({
      label: ack.committed ? "COMMIT_EXECUTED" : "REPLAY_EXECUTED",
      outcome: ack.committed ? "COMMITTED" : "REPLAY",
      replay: ack.replay, savedIds: ack.savedIds, count: ack.count,
      attemptedRpc,
      committedWrites: ack.committed ? ack.count : 0,
      idempotencyKey: input.idempotencyKey, seasonId: input.seasonId,
      retryKey: input.idempotencyKey,
    })
  }
}

export async function POST(request: Request) {
  return makeCommitPOST({
    authorize: async () => {
      const { createClient } = await import("../../../../../../../lib/supabase/server.ts")
      const auth = await requireCapability(await createClient(), "squad.edit")
      if (!auth.ok) return auth
      return { ok: true, userId: auth.userId, clubId: auth.clubId, role: auth.role }
    },
  })(request)
}
