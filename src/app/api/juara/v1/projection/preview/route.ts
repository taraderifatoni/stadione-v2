import type { JuaraRole } from "../../../../../../lib/juara/rbac.ts"
import {
  authzResponse,
  requireCapability,
  requireRequestClubScope,
} from "../../../../../../lib/juara/server/authz.ts"
import { redactedJson } from "../../../../../../lib/juara/server/redacted-json.ts"
import { projectMonthlyCore } from "../../../../../../lib/juara/projection/project.ts"
import { projectForRole } from "../../../../../../lib/juara/projection/role-safe.ts"
import type { W07Role } from "../../../../../../lib/juara/projection/types.ts"

export const W08_PREVIEW_MAX_REQUEST_BYTES = 1024 * 1024

export type AuthorizeProjection =
  | { ok: true; clubId: string; role: string; userId: string }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }

export interface ProjectionPreviewDeps {
  authorize: () => Promise<AuthorizeProjection>
  projectCore?: typeof projectMonthlyCore
}

const ROLE_MAP: Record<string, { juaraRole: JuaraRole; w07Role: W07Role }> = {
  OWNER: { juaraRole: "OWNER", w07Role: "OWN" },
  OWN: { juaraRole: "OWNER", w07Role: "OWN" },
  CEO: { juaraRole: "CEO", w07Role: "CEO" },
  FINANCE_CONTROLLER: { juaraRole: "FINANCE_CONTROLLER", w07Role: "FIN" },
  FIN: { juaraRole: "FINANCE_CONTROLLER", w07Role: "FIN" },
  SPORTING_DIRECTOR: { juaraRole: "SPORTING_DIRECTOR", w07Role: "SPO" },
  SPO: { juaraRole: "SPORTING_DIRECTOR", w07Role: "SPO" },
  HEAD_COACH: { juaraRole: "HEAD_COACH", w07Role: "COA" },
  COA: { juaraRole: "HEAD_COACH", w07Role: "COA" },
  CLUB_SECRETARY: { juaraRole: "CLUB_SECRETARY", w07Role: "SEC" },
  SEC: { juaraRole: "CLUB_SECRETARY", w07Role: "SEC" },
}

const bad = (message: string, code = "INVALID_ENVELOPE") =>
  Response.json({ ok: false, error: message, code }, { status: 400 })

/**
 * PREVIEW_ONLY control flow: zero DB writes, zero RPCs, zero mutations.
 * Club scope comes from session membership; any foreign club_id/clubId hint is rejected.
 * Output passes through projectForRole allowlist AND redactedJson defense-in-depth.
 */
export function makeProjectionPreviewPOST(deps: ProjectionPreviewDeps) {
  return async function POST(request: Request): Promise<Response> {
    const auth = await deps.authorize()
    if (!auth.ok) {
      return Response.json({ ok: false, error: auth.error, code: auth.code }, { status: auth.status })
    }

    const mappedRole = ROLE_MAP[auth.role]
    if (!mappedRole) {
      return Response.json(
        { ok: false, error: "Peran tidak didukung untuk pratinjau proyeksi.", code: "UNSUPPORTED_ROLE" },
        { status: 403 }
      )
    }

    const declared = Number(request.headers.get("content-length") ?? 0)
    if (Number.isFinite(declared) && declared > W08_PREVIEW_MAX_REQUEST_BYTES) {
      return bad("Badan permintaan terlalu besar.", "REQUEST_TOO_LARGE")
    }
    if (!request.body) {
      return bad("Badan permintaan kosong.", "INVALID_ENVELOPE")
    }

    const reader = request.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > W08_PREVIEW_MAX_REQUEST_BYTES) {
          await reader.cancel()
          return bad("Badan permintaan terlalu besar.", "REQUEST_TOO_LARGE")
        }
        chunks.push(value)
      }
    } catch {
      return bad("Badan permintaan tidak dapat dibaca.", "INVALID_ENVELOPE")
    }

    const text = Buffer.concat(chunks).toString("utf8")
    if (text.trim().length === 0) {
      return bad("Badan permintaan kosong.", "INVALID_ENVELOPE")
    }

    let raw: unknown
    try {
      raw = JSON.parse(text)
    } catch {
      return bad("JSON tidak valid.", "INVALID_JSON")
    }

    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return bad("Envelope permintaan harus objek.", "INVALID_ENVELOPE")
    }

    const scopeDenied = requireRequestClubScope(raw, auth.clubId)
    if (scopeDenied) {
      return authzResponse(scopeDenied)
    }

    const body = raw as Record<string, unknown>
    const projectionInput: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(body)) {
      if (key === "club_id") continue
      projectionInput[key] = value
    }
    projectionInput.clubId = auth.clubId

    const core = (deps.projectCore ?? projectMonthlyCore)(projectionInput)
    if (!core.ok) {
      const primary =
        core.issues.find((entry) => entry.code === "SUPERSEDES_UNSUPPORTED") ?? core.issues[0]
      return redactedJson(
        {
          ok: false,
          error: primary?.message ?? "Input proyeksi tidak valid.",
          code: primary?.code ?? "INVALID_SCHEMA",
          issues: core.issues,
        },
        mappedRole.juaraRole,
        { status: 400 }
      )
    }

    const roleSafe = projectForRole(core.output, mappedRole.w07Role)
    if (!roleSafe.ok) {
      const primary = roleSafe.issues[0]
      return Response.json(
        {
          ok: false,
          error: primary?.message ?? "Peran tidak didukung.",
          code: primary?.code ?? "UNSUPPORTED_ROLE",
          issues: roleSafe.issues,
        },
        { status: 403 }
      )
    }

    return redactedJson(
      {
        ok: true,
        previewOnly: true,
        ...roleSafe.output,
      },
      mappedRole.juaraRole,
      { status: 200 }
    )
  }
}

export async function POST(request: Request): Promise<Response> {
  return makeProjectionPreviewPOST({
    authorize: async () => {
      const { createClient } = await import("../../../../../../lib/supabase/server.ts")
      const auth = await requireCapability(await createClient(), "playbook.read")
      if (!auth.ok) return auth
      return { ok: true, userId: auth.userId, clubId: auth.clubId, role: auth.role }
    },
  })(request)
}
